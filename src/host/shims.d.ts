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
  interface ToolSpec {
    name: string
    description: string
    parameters: Record<string, { type: 'string'; enum?: readonly string[]; required?: true; description?: string }>
    output: {
      schema: { type: 'string' }
      render(args: unknown, value: string): { type: 'text'; text: string }[]
    }
    execute(args: Record<string, string | undefined>): Promise<string>
  }
  export function defineTool(spec: ToolSpec): unknown
}
