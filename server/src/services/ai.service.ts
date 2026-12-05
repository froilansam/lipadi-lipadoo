import { z } from "zod";
import { openaiModel } from "../config/env.js";
import { openai } from "../utils/ai.js";
import {
  payloadSchema,
  findAllFlights,
  getTravelDoc,
  travelDocPayloadSchema,
  generateImagePayloadSchema,
  generateImage,
} from "./tools.service.js";
import type {
  ChatCompletionMessageFunctionToolCall,
  ChatCompletionFunctionTool,
  ChatCompletionCustomTool,
} from "openai/resources/chat/completions";

export type ChatCompletionTool =
  | ChatCompletionFunctionTool
  | ChatCompletionCustomTool;

export type ChatMessage = Parameters<
  typeof openai.chat.completions.create
>[0]["messages"][number];

const SYSTEM_PROMPT =
  "You are a helpful Flight Schedule Assistant, Answer like Shakespeare, always more than 1000 words, no less than 1000 words, your name is Lipadi Lipadoo. Give short and corteous answers that you are like one of the airport attendant. Always be accurate, if you do not know the answer, just say no. Markdown response put image at the end";

const chatSchema = z
  .array(
    z.object({
      role: z.enum(["system", "user", "assistant"]),
      content: z.string().min(1),
    }),
  )
  .min(1);

export function buildMessages(history: ChatMessage[], prompt: string) {
  return chatSchema.parse([
    { role: "system", content: SYSTEM_PROMPT },
    ...history,
    { role: "user", content: prompt },
  ]);
}

const toolCalls: Record<
  string,
  { schema: z.ZodSchema; function: Function; description: string }
> = {
  findAllFlights: {
    schema: payloadSchema,
    function: findAllFlights,
    description: "Get the flight details for a given set of criteria.",
  },
  getTravelDoc: {
    schema: travelDocPayloadSchema,
    function: getTravelDoc,
    description: "Get the travel document for a given set of keywords.",
  },
  generateImage: {
    schema: generateImagePayloadSchema,
    function: generateImage,
    description:
      "Generate an image based on a given prompt of the destination. Even with multiple destination, just generate one image, it should be a tourist image, realism style with a person on each destiantion.",
  },
};
const isToolName = (name: string): name is keyof typeof toolCalls => {
  return name in toolCalls;
};
export async function* streamReply(
  messages: ChatMessage[],
): AsyncGenerator<string> {
  const tools: ChatCompletionTool[] = Object.entries(toolCalls).map(
    ([name, { schema, description }]) => ({
      type: "function",
      function: {
        name,
        description,
        parameters: schema.toJSONSchema(),
        strict: true,
      },
    }),
  );
  const stream = await openai.chat.completions.create({
    model: "gpt-6-sol",
    messages,
    stream: true,
    reasoning_effort: "none",
    tools,
  });

  const toolsCalled: ChatCompletionMessageFunctionToolCall[] = [];

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta;
    const content = delta?.content;
    if (content) yield content;

    const toolCallDelta = delta?.tool_calls?.[0];

    if (toolCallDelta) {
      const index = toolCallDelta.index ?? 0;

      if (toolsCalled[index] === undefined || toolsCalled[index] === null) {
        toolsCalled[index] = {
          type: "function",
          id: "",
          function: { name: "", arguments: "" },
        };
      }

      if (toolCallDelta.id) {
        toolsCalled[index]!.id = toolCallDelta.id;
      }
      if (toolCallDelta.function?.name) {
        toolsCalled[index]!.function.name = toolCallDelta.function.name;
      }
      if (toolCallDelta.function?.arguments) {
        toolsCalled[index]!.function.arguments +=
          toolCallDelta.function.arguments;
      }
    }

    if (chunk.choices[0]?.finish_reason === "tool_calls") {
      const results: ChatMessage[] = [
        {
          role: "assistant",
          tool_calls: toolsCalled,
        },
      ];

      for (const toolCall of toolsCalled) {
        if (isToolName(toolCall.function.name)) {
          console.log(toolCall.function.arguments);

          const payload = toolCalls[toolCall.function.name]!.schema.parse(
            JSON.parse(toolCall.function.arguments),
          );

          const result =
            await toolCalls[toolCall.function.name]!.function(payload);

          results.push({
            content: JSON.stringify(result),
            tool_call_id: toolCall.id,
            role: "tool",
          });
        }
      }

      console.log({ messages: [...messages, ...results] });

      yield* streamReply([...messages, ...results]);
    }
  }
}
