declare const __WDW_WORKER_SRC__: string

/** 资产 SVG 以文本形式打进客户端包，运行时再光栅化成纹理。 */
declare module '*.svg' {
  const source: string
  export default source
}
