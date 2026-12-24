declare const __WDW_VERSION__: string

declare module '@deepseek-ai/schemastery' {
  interface Schema<T = unknown> {
    default(value: T): Schema<T>
    description(text: string): Schema<T>
    min(value: number): Schema<T>
    max(value: number): Schema<T>
  }
  const Schema: {
    object<T>(fields: { [K in keyof T]: Schema<T[K]> }): Schema<T>
    string(): Schema<string>
    number(): Schema<number>
    natural(): Schema<number>
    boolean(): Schema<boolean>
  }
  export default Schema
}

declare module '@deepseek-ai/dsh-tools' {
  /** One property of a tool's parameter object, in the author's schema DSL. */
  export interface ParameterSpec {
    type: 'string' | 'number' | 'integer' | 'boolean' | 'null' | 'array' | 'object' | 'json'
    description?: string
    enum?: readonly (string | number)[]
    required?: true
    items?: ParameterSpec
    properties?: Record<string, ParameterSpec>
    additionalProperties?: boolean
  }

  export interface TextBlock {
    type: 'text'
    text: string
  }

  export interface ToolSpec<Args, Value> {
    name: string
    description: string
    parameters: Record<string, ParameterSpec>
    output: {
      schema: { type: 'json' } | { type: 'string' }
      render(args: Args, value: Value): TextBlock[]
      /** Replayable display metadata; it reaches the chat card as the result's `meta`. */
      presentationMeta?(args: Args, value: Value): unknown
    }
    timeoutMs?: number
    isConcurrencySafe?(args: Args): boolean
    execute(args: Args): Promise<Value>
  }

  export function defineTool<Args, Value>(spec: ToolSpec<Args, Value>): unknown
}
