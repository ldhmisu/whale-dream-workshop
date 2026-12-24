import { createRequire as __wdwCreateRequire } from 'node:module';
const require = __wdwCreateRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/constants.js"(exports, module) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module.exports = {
      BINARY_TYPES,
      CLOSE_TIMEOUT: 3e4,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: /* @__PURE__ */ Symbol("kIsForOnEventAttribute"),
      kListener: /* @__PURE__ */ Symbol("kListener"),
      kStatusCode: /* @__PURE__ */ Symbol("status-code"),
      kWebSocket: /* @__PURE__ */ Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/buffer-util.js"(exports, module) {
    "use strict";
    var { websocketMask, websocketUnmask } = __require("http");
    var {
      types: { isAnyArrayBuffer }
    } = __require("util");
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function concatSlow(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) {
        const buf = list[0];
        if (buf.length === buf.buffer.byteLength) return buf;
        const target2 = Buffer.allocUnsafeSlow(buf.length);
        target2.set(buf);
        return target2;
      }
      const target = Buffer.allocUnsafeSlow(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (isAnyArrayBuffer(data)) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module.exports = {
      concat,
      concatSlow,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (websocketMask) {
      module.exports.mask = function(source, mask, output, offset, length) {
        if (length < 24) _mask(source, mask, output, offset, length);
        else websocketMask(source, mask, output, offset, length);
      };
      module.exports.unmask = function(buffer, mask) {
        if (buffer.length < 24) _unmask(buffer, mask);
        else websocketUnmask(buffer, mask);
      };
    } else if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = __require("bufferutil");
        module.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/limiter.js"(exports, module) {
    "use strict";
    var kDone = /* @__PURE__ */ Symbol("kDone");
    var kRun = /* @__PURE__ */ Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module.exports = Limiter;
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/permessage-deflate.js"(exports, module) {
    "use strict";
    var zlib = __require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode, NOOP } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = /* @__PURE__ */ Symbol("permessage-deflate");
    var kTotalLength = /* @__PURE__ */ Symbol("total-length");
    var kCallback = /* @__PURE__ */ Symbol("callback");
    var kBuffers = /* @__PURE__ */ Symbol("buffers");
    var windowBitsRegex = /^(?:[89]|1[0-5])$/;
    var zlibLimiter;
    var PerMessageDeflate2 = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {Boolean} [options.isServer=false] Create the instance in either
       *     server or client mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       */
      constructor(options) {
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._maxPayload = this._options.maxPayload | 0;
        this._isServer = !!this._options.isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && (typeof params.client_max_window_bits === "number" ? opts.clientMaxWindowBits > params.client_max_window_bits : !params.client_max_window_bits)) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        if (response.length > 1) {
          throw new Error("Multiple extension negotiation responses");
        }
        const params = response[0];
        if (!params.client_no_context_takeover) {
          if (this._options.clientNoContextTakeover) {
            params.client_no_context_takeover = true;
          }
        } else if (this._options.clientNoContextTakeover === false) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (this._options.serverNoContextTakeover && !params.server_no_context_takeover) {
          throw new Error('Missing parameter "server_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        if (typeof this._options.serverMaxWindowBits === "number" && (!params.server_max_window_bits || params.server_max_window_bits > this._options.serverMaxWindowBits)) {
          throw new Error('Missing or invalid parameter "server_max_window_bits"');
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key) => {
            let value = params[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                if (!windowBitsRegex.test(value)) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = +value;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              if (!windowBitsRegex.test(value)) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = +value;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          if (!this._inflate) {
            return;
          }
          const concat = fin ? bufferUtil.concat : bufferUtil.concatSlow;
          const data2 = concat(this._inflate[kBuffers], this._inflate[kTotalLength]);
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module.exports = PerMessageDeflate2;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this.removeListener("data", inflateOnData);
      this.removeListener("error", inflateOnError);
      this.on("error", NOOP);
      this.close();
      this[kPerMessageDeflate]._inflate = null;
      const err = new RangeError("Max payload size exceeded");
      err.code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      err[kStatusCode] = 1009;
      this[kCallback](err);
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/validation.js"(exports, module) {
    "use strict";
    var { isUtf8 } = __require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = __require("utf-8-validate");
        module.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/receiver.js"(exports, module) {
    "use strict";
    var { Writable } = __require("stream");
    var PerMessageDeflate2 = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxBufferedChunks = options.maxBufferedChunks | 0;
        this._maxFragments = options.maxFragments | 0;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._headIndex = 0;
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._numFragments = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._errored || this._opcode === 8 && this._state === GET_INFO) {
          cb();
          return;
        }
        if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
          cb(
            this.createError(
              RangeError,
              "Too many buffered chunks",
              false,
              1008,
              "WS_ERR_TOO_MANY_BUFFERED_PARTS"
            )
          );
          return;
        }
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        const head = this._buffers[this._headIndex];
        if (n === head.length) {
          this._headIndex++;
          if (!this._fin && !this._compressed && this._state === GET_DATA && head.length !== head.buffer.byteLength) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(head);
            return dst2;
          }
          return head;
        }
        if (n < head.length) {
          this._buffers[this._headIndex] = new FastBuffer(
            head.buffer,
            head.byteOffset + n,
            head.length - n
          );
          if (!this._fin && !this._compressed && this._state === GET_DATA) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(new Uint8Array(head.buffer, head.byteOffset, n));
            return dst2;
          }
          return new FastBuffer(head.buffer, head.byteOffset, n);
        }
        let dst;
        if (!this._fin && !this._compressed && this._state === GET_DATA) {
          dst = Buffer.allocUnsafeSlow(n);
        } else {
          dst = Buffer.allocUnsafe(n);
        }
        do {
          const buf = this._buffers[this._headIndex];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(buf, offset);
            this._headIndex++;
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[this._headIndex] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Flushes already consumed buffers.
       *
       * @private
       */
      flushConsumedBuffers() {
        if (this._headIndex === 0) return;
        this._buffers.splice(0, this._headIndex);
        this._headIndex = 0;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this.flushConsumedBuffers();
              this._loop = false;
              return;
          }
        } while (this._loop);
        this.flushConsumedBuffers();
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        let buf = this._buffers[this._headIndex];
        if (buf.length > 2) {
          this._bufferedBytes -= 2;
          this._buffers[this._headIndex] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + 2,
            buf.length - 2
          );
        } else {
          buf = this.consume(2);
        }
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate2.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        this._mask = void 0;
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
          const error = this.createError(
            RangeError,
            "Too many message fragments",
            false,
            1008,
            "WS_ERR_TOO_MANY_BUFFERED_PARTS"
          );
          cb(error);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._numFragments = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message2, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message2}` : message2
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module.exports = Receiver2;
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/sender.js"(exports, module) {
    "use strict";
    var { Duplex } = __require("stream");
    var { randomFillSync } = __require("crypto");
    var {
      types: { isUint8Array }
    } = __require("util");
    var PerMessageDeflate2 = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = /* @__PURE__ */ Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) {
          return dataLength ? [target, data] : [target];
        }
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (!dataLength) return [target];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else if (isUint8Array(data)) {
            buf.set(data, 2);
          } else {
            throw new TypeError("Second argument must be a string or a Uint8Array");
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/event-target.js"(exports, module) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = /* @__PURE__ */ Symbol("kCode");
    var kData = /* @__PURE__ */ Symbol("kData");
    var kError = /* @__PURE__ */ Symbol("kError");
    var kMessage = /* @__PURE__ */ Symbol("kMessage");
    var kReason = /* @__PURE__ */ Symbol("kReason");
    var kTarget = /* @__PURE__ */ Symbol("kTarget");
    var kType = /* @__PURE__ */ Symbol("kType");
    var kWasClean = /* @__PURE__ */ Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message2) {
            const event = new CloseEvent("close", {
              code,
              reason: message2.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/extension.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function push(dest, name2, elem) {
      if (dest[name2] === void 0) dest[name2] = [elem];
      else dest[name2].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name2 = header.slice(start, end);
            if (code === 44) {
              push(offers, name2, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name2;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push(params, header.slice(start, end), true);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push(params, paramName, value);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start, end);
      if (extensionName === void 0) {
        push(offers, token, params);
      } else {
        if (paramName === void 0) {
          push(params, token, true);
        } else if (mustUnescape) {
          push(params, paramName, token.replace(/\\/g, ""));
        } else {
          push(params, paramName, token);
        }
        push(offers, extensionName, params);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension2) => {
        let configurations = extensions[extension2];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension2].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module.exports = { format, parse };
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/websocket.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var https = __require("https");
    var http = __require("http");
    var net = __require("net");
    var querystring = __require("querystring");
    var tls = __require("tls");
    var { randomBytes: randomBytes2, createHash } = __require("crypto");
    var { Duplex, Readable } = __require("stream");
    var { URL: URL2 } = __require("url");
    var PerMessageDeflate2 = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      CLOSE_TIMEOUT,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var kAborted = /* @__PURE__ */ Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            if (!options || options.protocols === void 0) {
              protocols = [];
            } else if (Array.isArray(options.protocols)) {
              protocols = options.protocols;
            } else {
              protocols = [options.protocols];
            }
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              if (options.protocols === void 0) {
                protocols = [];
              } else if (Array.isArray(options.protocols)) {
                protocols = options.protocols;
              } else {
                protocols = [options.protocols];
              }
            } else {
              protocols = [protocols];
            }
          }
          options = initAsClient(this, address, protocols, options);
        } else {
          this._isServer = true;
        }
        if (options.autoPong) {
          this._autoPong = true;
          this._autoPongComplete = () => autoPongComplete(this);
          this._pendingAutoPongs = 0;
          this._maxPendingAutoPongs = options.maxPendingAutoPongs | 0;
        }
        this._closeTimeout = options.closeTimeout;
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxBufferedChunks: options.maxBufferedChunks,
          maxFragments: options.maxFragments,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate2.extensionName]) {
          this._extensions[PerMessageDeflate2.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        this._readyState = _WebSocket.CLOSING;
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate2.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module.exports = WebSocket2;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        closeTimeout: CLOSE_TIMEOUT,
        protocolVersion: protocolVersions[1],
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        maxPendingAutoPongs: 60,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        protocols: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL2) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL2(address);
        } catch {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
        parsedUrl = new URL2(parsedUrl);
        parsedUrl.protocol = parsedUrl.protocol === "http:" ? "ws:" : "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes2(16).toString("base64");
      const request = isSecure ? https.request : http.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate2({
          ...opts.perMessageDeflate,
          isServer: false,
          maxPayload: opts.maxPayload
        });
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate2.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        const username = querystring.unescape(parsedUrl.username);
        const password = querystring.unescape(parsedUrl.password);
        opts.auth = `${username}:${password}`;
      }
      if (isIpcUrl) {
        const i = opts.path.indexOf(":");
        if (i === -1) {
          opts.socketPath = opts.path;
          opts.path = "";
        } else {
          opts.socketPath = opts.path.slice(0, i);
          opts.path = opts.path.slice(i + 1);
        }
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        try {
          req = websocket._req = request(opts);
        } catch (err) {
          if (websocket._redirects === 0) throw err;
          emitErrorAndClose(websocket, err);
          return;
        }
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("information", (info) => {
        if (req[kAborted]) return;
        abortHandshake(
          websocket,
          req,
          `Unexpected server response: ${info.statusCode}`
        );
      });
      req.on("response", (res) => {
        if (req[kAborted]) return;
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        if (req[kAborted]) return;
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message2 = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message2);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message2 = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message2);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate2.extensionName) {
            const message2 = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message2);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate2.extensionName]);
          } catch (err) {
            const message2 = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message2);
            return;
          }
          websocket._extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxBufferedChunks: opts.maxBufferedChunks,
          maxFragments: opts.maxFragments,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
      return opts;
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message2) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message2);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeCode = code;
      if (reason.length === 0) {
        websocket._closeMessage = EMPTY_BUFFER;
      } else {
        websocket._closeMessage = Buffer.allocUnsafeSlow(reason.length);
        websocket._closeMessage.set(reason);
      }
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong && websocket.readyState === WebSocket2.OPEN) {
        if (websocket._maxPendingAutoPongs > 0 && websocket._pendingAutoPongs >= websocket._maxPendingAutoPongs) {
          websocket.terminate();
        } else {
          websocket._pendingAutoPongs++;
          websocket.pong(data, !this._isServer, websocket._autoPongComplete);
        }
      }
      websocket.emit("ping", data);
    }
    function autoPongComplete(websocket) {
      websocket._pendingAutoPongs--;
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        websocket._closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
        const chunk = this.read(this._readableState.length);
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/stream.js"(exports, module) {
    "use strict";
    var WebSocket2 = require_websocket();
    var { Duplex } = __require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message2(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module.exports = createWebSocketStream2;
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/subprotocol.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module.exports = { parse };
  }
});

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "node_modules/.pnpm/ws@8.23.4/node_modules/ws/lib/websocket-server.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var http = __require("http");
    var { Duplex } = __require("stream");
    var { createHash } = __require("crypto");
    var extension2 = require_extension();
    var PerMessageDeflate2 = require_permessage_deflate();
    var subprotocol2 = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Number} [options.closeTimeout=30000] Duration in milliseconds to
       *     wait for the closing handshake to finish after `websocket.close()` is
       *     called
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxBufferedChunks=262144] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=16384] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Number} [options.maxPendingAutoPongs=60] The maximum number of
       *     pending automatic pongs
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxBufferedChunks: 256 * 1024,
          maxFragments: 16 * 1024,
          maxPayload: 100 * 1024 * 1024,
          maxPendingAutoPongs: 60,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          closeTimeout: CLOSE_TIMEOUT,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http.createServer((req, res) => {
            const body = http.STATUS_CODES[426];
            res.writeHead(426, {
              Connection: "Upgrade",
              "Content-Length": body.length,
              "Content-Type": "text/plain",
              Upgrade: "websocket"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message2 = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message2, {
            Allow: "GET"
          });
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message2 = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message2);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message2 = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message2);
          return;
        }
        if (version !== "13" && version !== "8") {
          const message2 = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message2, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol2.parse(secWebSocketProtocol);
          } catch (err) {
            const message2 = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message2);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate2({
            ...this.options.perMessageDeflate,
            isServer: true,
            maxPayload: this.options.maxPayload
          });
          try {
            const offers = extension2.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate2.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate2.extensionName]);
              extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message2 = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message2);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === "8" ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message2, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message2, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate2.extensionName]) {
          const params = extensions[PerMessageDeflate2.extensionName].params;
          const value = extension2.format({
            [PerMessageDeflate2.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxBufferedChunks: this.options.maxBufferedChunks,
          maxFragments: this.options.maxFragments,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module.exports = WebSocketServer2;
    function addListeners(server, map) {
      for (const event of Object.keys(map)) server.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message2, headers) {
      message2 = message2 || http.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message2),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message2
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message2, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message2);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message2, headers);
      }
    }
  }
});

// src/host/index.ts
import Schema from "@deepseek-ai/schemastery";
import { defineTool as defineTool2 } from "@deepseek-ai/dsh-tools";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// packages/server/src/lan-room.ts
import { createServer } from "node:http";
import { randomInt, timingSafeEqual } from "node:crypto";
import { networkInterfaces } from "node:os";

// node_modules/.pnpm/ws@8.23.4/node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// packages/protocol/src/index.ts
var PROTOCOL_VERSION = 4;
function encode(message2) {
  return JSON.stringify(message2);
}
function decode(raw) {
  if (typeof raw !== "string") return null;
  try {
    const value = JSON.parse(raw);
    if (typeof value === "object" && value !== null && typeof value.t === "string") return value;
  } catch {
  }
  return null;
}
function isCount(value) {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}
function parseCommand(value) {
  if (typeof value !== "object" || value === null) return null;
  const raw = value;
  if (!isCount(raw.actor)) return null;
  const actor = raw.actor;
  switch (raw.t) {
    case "move":
      return Number.isInteger(raw.x) && Number.isInteger(raw.y) ? { t: "move", actor, x: raw.x, y: raw.y } : null;
    case "attack":
      return isCount(raw.target) ? { t: "attack", actor, target: raw.target } : null;
    case "talk":
      return isCount(raw.target) ? { t: "talk", actor, target: raw.target } : null;
    case "use":
      return typeof raw.item === "string" && raw.item !== "" ? { t: "use", actor, item: raw.item } : null;
    case "choose":
      if (raw.option === void 0) return { t: "choose", actor };
      return Number.isInteger(raw.option) && raw.option >= 0 ? { t: "choose", actor, option: raw.option } : null;
    case "cast": {
      if (typeof raw.skill !== "string" || raw.skill === "") return null;
      if (raw.target !== void 0 && !isCount(raw.target)) return null;
      if ((raw.x !== void 0 || raw.y !== void 0) && (!Number.isInteger(raw.x) || !Number.isInteger(raw.y))) return null;
      return {
        t: "cast",
        actor,
        skill: raw.skill,
        ...raw.target === void 0 ? {} : { target: raw.target },
        ...raw.x === void 0 ? {} : { x: raw.x, y: raw.y }
      };
    }
    default:
      return null;
  }
}

// packages/server/src/lan-room.ts
var ROOM_PATH = "/wdw/room";
var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCode() {
  let code = "";
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}
function sameCode(given, expected) {
  if (given === null) return false;
  const a = Buffer.from(given.toUpperCase());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
function lanAddresses() {
  const found = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const item of list ?? []) {
      if (item.family === "IPv4" && !item.internal) found.push(item.address);
    }
  }
  return found;
}
var LanRoom = class {
  constructor(options) {
    this.options = options;
  }
  options;
  server;
  sockets;
  code = null;
  port = null;
  error = null;
  state() {
    return {
      running: this.server !== void 0 && this.port !== null,
      port: this.port,
      code: this.code,
      addresses: this.port === null ? [] : lanAddresses(),
      peers: this.options.session.connected(),
      error: this.error
    };
  }
  async start() {
    if (this.server !== void 0) return this.state();
    const code = makeCode();
    const server = createServer((_request, response) => {
      response.writeHead(404, { "cache-control": "no-store" });
      response.end();
    });
    const sockets = new import_websocket_server.default({
      server,
      path: ROOM_PATH,
      maxPayload: 64 * 1024,
      verifyClient: (info, done) => {
        const url = new URL(info.req.url ?? "/", "http://room");
        if (!sameCode(url.searchParams.get("code"), code)) return done(false, 403, "wrong room code");
        if (this.options.session.connected() >= this.options.maxPeers) return done(false, 503, "room is full");
        done(true);
      }
    });
    sockets.on("connection", (socket) => this.accept(socket));
    sockets.on("error", () => {
    });
    try {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(this.options.port, this.options.host, () => {
          server.off("error", reject);
          resolve();
        });
      });
    } catch (cause) {
      sockets.close();
      server.close();
      const failure = cause;
      this.error = failure.code === "EADDRINUSE" ? `port ${this.options.port} is already in use` : failure.message;
      this.options.onChange();
      return this.state();
    }
    const address = server.address();
    this.server = server;
    this.sockets = sockets;
    this.code = code;
    this.port = typeof address === "object" && address !== null ? address.port : this.options.port;
    this.error = null;
    this.options.onChange();
    return this.state();
  }
  accept(socket) {
    const peer = {
      send: (message2) => {
        if (socket.readyState === socket.OPEN) socket.send(encode(message2));
      },
      close: () => {
        socket.close();
      }
    };
    this.options.session.connect(peer);
    socket.on("message", (data, isBinary) => {
      const message2 = isBinary ? null : decode(data.toString());
      if (message2 === null) {
        if (socket.readyState === socket.OPEN) {
          socket.send(encode({ t: "error", code: "bad-message", message: "expected a JSON text frame" }));
        }
        return;
      }
      this.options.session.message(peer, message2);
    });
    socket.on("error", () => {
    });
    socket.on("close", () => {
      this.options.session.disconnect(peer);
      this.options.onChange();
    });
  }
  /** Close every peer, end the game and release the port. Resolves once the listener is closed. */
  async stop() {
    const server = this.server;
    const sockets = this.sockets;
    this.server = void 0;
    this.sockets = void 0;
    this.code = null;
    this.port = null;
    this.error = null;
    if (server !== void 0 && sockets !== void 0) {
      for (const client of sockets.clients) client.terminate();
      await new Promise((resolve) => sockets.close(() => resolve()));
      await new Promise((resolve) => server.close(() => resolve()));
      server.closeAllConnections();
    }
    this.options.session.close();
    this.options.onChange();
    return this.state();
  }
};

// packages/mapkit/src/walk.ts
var MAX_STEP = 1;
var NEIGHBOURS = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1]
];
function canStep(grid, from, to, diagonal) {
  if (grid.block[to] !== 0) return false;
  if (Math.abs(grid.height[from] - grid.height[to]) > MAX_STEP) return false;
  if (!diagonal) return true;
  const w = grid.w;
  const fx = from % w;
  const fy = (from - fx) / w;
  const tx = to % w;
  const ty = (to - tx) / w;
  return grid.block[fy * w + tx] === 0 && grid.block[ty * w + fx] === 0;
}
function reachableFrom(grid, from) {
  const seen = new Uint8Array(grid.w * grid.h);
  const queue = [from];
  seen[from] = 1;
  while (queue.length > 0) {
    const current = queue.pop();
    const x = current % grid.w;
    const y = (current - x) / grid.w;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
      const next = ny * grid.w + nx;
      if (seen[next] === 1) continue;
      if (!canStep(grid, current, next, dx !== 0 && dy !== 0)) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
}

// packages/mapkit/src/load.ts
var STAT_KEYS = ["hp", "atk", "def", "speed", "range", "attackInterval"];
var BLOCKED = 1;
var NO_DECO = 255;
var BALANCE = {
  stats: {
    hp: [1, 5e3],
    atk: [0, 500],
    def: [0, 200],
    speed: [0, 12],
    range: [0, 8],
    attackInterval: [1, 200]
  },
  level: [1, 20],
  cooldown: [0, 2e3],
  skillRange: [0, 12],
  radius: [0, 8],
  amount: [0, 1e3],
  scalePpm: [0, 1e5],
  ticks: [1, 2e3],
  count: [1, 99]
};
var Problems = class {
  list = [];
  add(message2) {
    this.list.push(message2);
  }
  get all() {
    return this.list;
  }
};
function isCount2(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}
function inBand(value, band) {
  return value >= band[0] && value <= band[1];
}
function checkNumber(owner, label, value, band, problems) {
  if (!isCount2(value)) {
    problems.add(`${owner} has a ${label} that is not a whole number of at least 0`);
    return;
  }
  if (!inBand(value, band)) problems.add(`${owner} has ${label} ${value}, outside the allowed ${band[0]}..${band[1]}`);
}
function checkStat(owner, key, value, problems) {
  checkNumber(owner, key, value, BALANCE.stats[key], problems);
}
function readLayer(rows, w, h, label, problems, read, optional = false) {
  const data = new Uint8Array(w * h);
  if (rows === void 0 || optional && rows.length === 0) return data;
  if (rows.length !== h) problems.add(`${label} has ${rows.length} rows, expected ${h}`);
  for (let y = 0; y < rows.length && y < h; y++) {
    const row = rows[y];
    if (row.length !== w) problems.add(`${label} row ${y} has ${row.length} tiles, expected ${w}`);
    for (let x = 0; x < row.length && x < w; x++) {
      const value = read(row[x]);
      if (value === null) {
        problems.add(`${label} row ${y} column ${x} has an unreadable character ${JSON.stringify(row[x])}`);
        continue;
      }
      data[y * w + x] = value;
    }
  }
  return data;
}
function resolveUnit(defs2, id, chain) {
  const raw = defs2[id];
  if (raw === void 0) throw new Error(`unknown unit def "${id}"`);
  if (chain.includes(id)) throw new Error(`unit def "${id}" inherits itself (${[...chain, id].join(" -> ")})`);
  const base = raw.base === void 0 ? void 0 : resolveUnit(defs2, raw.base, [...chain, id]);
  const stats = { ...base?.stats, ...raw.stats };
  const missing = STAT_KEYS.filter((key) => stats[key] === void 0);
  if (missing.length > 0) throw new Error(`unit def "${id}" leaves ${missing.join(", ")} undefined`);
  return {
    id,
    name: raw.name ?? base?.name ?? {},
    stats,
    skills: raw.skills ?? base?.skills ?? [],
    ai: raw.ai ?? base?.ai ?? "none",
    faction: raw.faction ?? base?.faction ?? "neutral",
    structure: raw.structure ?? base?.structure ?? false,
    art: raw.art ?? base?.art ?? {}
  };
}
function checkEffects(owner, effects, problems) {
  for (const effect of effects ?? []) {
    if (effect.kind === "damage" || effect.kind === "heal") {
      checkNumber(owner, `${effect.kind} amount`, effect.amount, BALANCE.amount, problems);
      if (effect.kind === "damage" && effect.scalePpm !== void 0) {
        checkNumber(owner, "damage scalePpm", effect.scalePpm, BALANCE.scalePpm, problems);
      }
      continue;
    }
    if (effect.kind === "buff") {
      if (effect.buff !== "slow" && effect.buff !== "fortify") problems.add(`${owner} uses unknown buff "${String(effect.buff)}"`);
      checkNumber(owner, "buff length", effect.ticks, BALANCE.ticks, problems);
      continue;
    }
    problems.add(`${owner} uses unknown effect "${String(effect.kind)}"`);
  }
}
function checkDefs(defs2, problems) {
  const units = {};
  for (const id of Object.keys(defs2.units)) {
    try {
      const unit = resolveUnit(defs2.units, id, []);
      for (const key of STAT_KEYS) checkStat(`unit def "${id}"`, key, unit.stats[key], problems);
      for (const skill of unit.skills) {
        if (defs2.skills[skill] === void 0) problems.add(`unit def "${id}" uses unknown skill "${skill}"`);
      }
      units[id] = unit;
    } catch (cause) {
      problems.add(cause instanceof Error ? cause.message : String(cause));
    }
  }
  for (const [id, skill] of Object.entries(defs2.skills)) {
    checkNumber(`skill "${id}"`, "cooldown", skill.cooldown, BALANCE.cooldown, problems);
    checkNumber(`skill "${id}"`, "range", skill.range, BALANCE.skillRange, problems);
    if (skill.target === "aoe") checkNumber(`skill "${id}"`, "radius", skill.radius, BALANCE.radius, problems);
    if (skill.target !== "self" && skill.target !== "unit" && skill.target !== "aoe") {
      problems.add(`skill "${id}" uses unknown target "${String(skill.target)}"`);
    }
    checkEffects(`skill "${id}"`, skill.effects, problems);
  }
  for (const [id, item] of Object.entries(defs2.items)) {
    if (item.type !== "consumable" && item.type !== "equipment" && item.type !== "quest") {
      problems.add(`item "${id}" uses unknown type "${String(item.type)}"`);
    }
    checkEffects(`item "${id}"`, item.effects, problems);
    for (const [key, value] of Object.entries(item.equip ?? {})) {
      if (!STAT_KEYS.includes(key)) problems.add(`item "${id}" equips an unknown stat ${key}`);
      else checkStat(`item "${id}" equip`, key, value, problems);
    }
  }
  return units;
}
var QUEST_STATES = ["locked", "active", "done"];
function checkRule(rule, refs, problems, owner) {
  if (rule.kind === "kill") {
    if (!refs.tags.has(rule.tag)) problems.add(`${owner} wants tag "${rule.tag}", which no placed unit or structure carries`);
    return;
  }
  if (rule.kind === "reach") {
    refs.regions.add(rule.region);
    return;
  }
  if (rule.kind === "party-wiped") return;
  if (rule.kind === "all-of" || rule.kind === "any-of") {
    if (rule.of.length === 0) problems.add(`${owner} is an empty ${rule.kind}`);
    rule.of.forEach((child, index) => checkRule(child, refs, problems, `${owner}[${index}]`));
    return;
  }
  problems.add(`${owner} uses unknown rule "${String(rule.kind)}"`);
}
function checkAction(owner, action, refs, problems) {
  switch (action.kind) {
    case "spawn":
      if (!refs.dormantTags.has(action.tag)) problems.add(`${owner} spawns tag "${action.tag}", which no dormant unit carries`);
      return;
    case "remove":
      refs.removed.add(action.tag);
      if (!refs.tags.has(action.tag)) problems.add(`${owner} removes tag "${action.tag}", which no placed unit or structure carries`);
      return;
    case "flag":
      if (typeof action.flag !== "string" || action.flag === "") problems.add(`${owner} sets a flag without a name`);
      if (typeof action.value !== "boolean") problems.add(`${owner} sets flag "${String(action.flag)}" to something that is not true or false`);
      return;
    case "quest":
      if (refs.quests.has(action.quest) === false) problems.add(`${owner} changes unknown quest "${action.quest}"`);
      if (action.state !== "active" && action.state !== "done") problems.add(`${owner} moves quest "${action.quest}" to unknown state "${String(action.state)}"`);
      return;
    case "dialogue":
      if (!refs.dialogues.has(action.dialogue)) problems.add(`${owner} opens unknown dialogue "${action.dialogue}"`);
      return;
    case "give":
      if (!refs.items.has(action.item)) problems.add(`${owner} gives unknown item "${action.item}"`);
      if (action.count !== void 0) checkNumber(owner, "item count", action.count, BALANCE.count, problems);
      return;
    default:
      problems.add(`${owner} uses unknown action "${String(action.kind)}"`);
  }
}
function checkActions(owner, actions, refs, problems) {
  for (const [index, action] of (actions ?? []).entries()) {
    checkAction(`${owner} action ${index}`, action, refs, problems);
  }
}
function checkCondition(owner, condition, refs, problems) {
  switch (condition.kind) {
    case "quest":
      if (!refs.quests.has(condition.quest)) problems.add(`${owner} asks about unknown quest "${condition.quest}"`);
      if (!QUEST_STATES.includes(condition.state)) problems.add(`${owner} asks about unknown quest state "${String(condition.state)}"`);
      return;
    case "flag":
      if (typeof condition.flag !== "string" || condition.flag === "") problems.add(`${owner} asks about a flag without a name`);
      if (condition.value !== void 0 && typeof condition.value !== "boolean") {
        problems.add(`${owner} asks about flag "${String(condition.flag)}" with a value that is not true or false`);
      }
      return;
    case "dead":
    case "alive":
      if (!refs.tags.has(condition.tag)) problems.add(`${owner} asks about tag "${condition.tag}", which no placed unit or structure carries`);
      return;
    default:
      problems.add(`${owner} uses unknown condition "${String(condition.kind)}"`);
  }
}
function checkEvent(owner, event, refs, problems) {
  switch (event.kind) {
    case "start":
      return;
    case "kill":
      if (!refs.tags.has(event.tag)) problems.add(`${owner} listens for tag "${event.tag}", which no placed unit or structure carries`);
      return;
    case "reach":
      refs.regions.add(event.region);
      return;
    case "pickup":
      if (!refs.items.has(event.item)) problems.add(`${owner} listens for unknown item "${event.item}"`);
      return;
    case "quest":
      if (!refs.quests.has(event.quest)) problems.add(`${owner} listens for unknown quest "${event.quest}"`);
      if (!QUEST_STATES.includes(event.state)) problems.add(`${owner} listens for unknown quest state "${String(event.state)}"`);
      return;
    default:
      problems.add(`${owner} uses unknown event "${String(event.kind)}"`);
  }
}
function checkObjective(owner, objective, refs, problems) {
  switch (objective.kind) {
    case "kill":
      if (!refs.tags.has(objective.tag)) problems.add(`${owner} wants tag "${objective.tag}", which no placed unit or structure carries`);
      return;
    case "reach":
      refs.regions.add(objective.region);
      return;
    case "pickup":
      if (!refs.items.has(objective.item)) problems.add(`${owner} wants unknown item "${objective.item}"`);
      return;
    case "talk":
      if (!refs.dialogues.has(objective.dialogue)) problems.add(`${owner} wants unknown dialogue "${objective.dialogue}"`);
      return;
    default:
      problems.add(`${owner} uses unknown objective "${String(objective.kind)}"`);
  }
}
function eventKey(event) {
  switch (event.kind) {
    case "start":
      return "start";
    case "kill":
      return `kill:${event.tag}`;
    case "reach":
      return `reach:${event.region}`;
    case "pickup":
      return `pickup:${event.item}`;
    case "quest":
      return `quest:${event.quest}:${event.state}`;
  }
}
function producedKeys(action, dialogueKeys) {
  switch (action.kind) {
    case "quest":
      return action.state === "active" ? [`quest:${action.quest}:active`, `quest:${action.quest}:done`] : [`quest:${action.quest}:done`];
    case "spawn":
      return [`kill:${action.tag}`];
    case "dialogue":
      return dialogueKeys.get(action.dialogue) ?? [];
    default:
      return [];
  }
}
function reportCycles(ids, edges, label, problems) {
  const color = ids.map(() => 0);
  const stack = [];
  const reported = /* @__PURE__ */ new Set();
  const visit = (node) => {
    color[node] = 1;
    stack.push(node);
    for (const next of edges.get(node) ?? []) {
      if (color[next] === 1) {
        const loop = stack.slice(stack.indexOf(next)).map((index) => ids[index]);
        const key = [...loop].sort().join("|");
        if (!reported.has(key)) {
          reported.add(key);
          problems.add(`${label} can loop forever: ${[...loop, ids[next]].join(" -> ")}`);
        }
        continue;
      }
      if (color[next] === 0) visit(next);
    }
    stack.pop();
    color[node] = 2;
  };
  for (let index = 0; index < ids.length; index++) if (color[index] === 0) visit(index);
}
function checkTriggerCycles(triggers, dialogues, problems) {
  const dialogueKeys = /* @__PURE__ */ new Map();
  for (const [id, dialogue] of Object.entries(dialogues)) {
    const keys = /* @__PURE__ */ new Set();
    for (const node of Object.values(dialogue.nodes)) {
      const actions = [...node.actions ?? [], ...(node.options ?? []).flatMap((option) => option.actions ?? [])];
      for (const action of actions) {
        if (action.kind === "quest" || action.kind === "spawn") {
          for (const key of producedKeys(action, dialogueKeys)) keys.add(key);
        }
      }
    }
    dialogueKeys.set(id, [...keys]);
  }
  const listeners = /* @__PURE__ */ new Map();
  triggers.forEach((trigger, index) => {
    const key = eventKey(trigger.event);
    listeners.set(key, [...listeners.get(key) ?? [], index]);
  });
  const edges = /* @__PURE__ */ new Map();
  triggers.forEach((trigger, index) => {
    const targets = /* @__PURE__ */ new Set();
    for (const action of trigger.actions) {
      for (const key of producedKeys(action, dialogueKeys)) {
        for (const target of listeners.get(key) ?? []) targets.add(target);
      }
    }
    edges.set(index, [...targets]);
  });
  reportCycles(triggers.map((trigger) => `trigger "${trigger.id}"`), edges, "the triggers", problems);
}
function checkQuestCycles(quests, problems) {
  const ids = Object.keys(quests);
  const index = new Map(ids.map((id, position) => [id, position]));
  const edges = /* @__PURE__ */ new Map();
  ids.forEach((id, position) => {
    const needs = [];
    for (const need of quests[id].requires ?? []) {
      const target = index.get(need);
      if (target !== void 0) needs.push(target);
    }
    edges.set(position, needs);
  });
  reportCycles(ids.map((id) => `quest "${id}"`), edges, "the quest chain", problems);
}
function checkReachability(map, refs, problems) {
  const { w, h } = map;
  const grid = { w, h, block: Uint8Array.from(map.block), height: map.height };
  for (const structure of map.placements.structures) {
    if (structure.tags.some((tag) => refs.removed.has(tag))) continue;
    grid.block[structure.y * w + structure.x] = BLOCKED;
  }
  const first = map.spawns[0];
  if (first === void 0) return;
  const seen = reachableFrom(grid, first.y * w + first.x);
  for (const spawn of map.spawns.slice(1)) {
    if (seen[spawn.y * w + spawn.x] !== 1) {
      problems.add(`spawn "${spawn.id}" cannot be reached from spawn "${first.id}"`);
    }
  }
  for (const id of refs.regions) {
    const rect = map.placements.regions[id];
    if (rect === void 0) continue;
    const [x0, y0, x1, y1] = rect;
    let reachable = false;
    for (let y = y0; y <= y1 && !reachable; y++) {
      for (let x = x0; x <= x1; x++) {
        if (seen[y * w + x] === 1) {
          reachable = true;
          break;
        }
      }
    }
    if (!reachable) problems.add(`region "${id}" cannot be reached from spawn "${first.id}"`);
  }
  const touches = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (seen[ny * w + nx] === 1) return true;
      }
    }
    return false;
  };
  for (const unit of map.placements.units) {
    if (!touches(unit.x, unit.y)) problems.add(`unit "${unit.id}" stands where the party can never reach it`);
  }
  for (const item of map.placements.items) {
    if (!touches(item.x, item.y)) problems.add(`item "${item.id}" lies where the party can never reach it`);
  }
}
function checkMap(files) {
  const { map, terrain: terrain2, entities, defs: defs2 } = files;
  const problems = new Problems();
  const refs = {
    tags: /* @__PURE__ */ new Set(),
    dormantTags: /* @__PURE__ */ new Set(),
    regions: /* @__PURE__ */ new Set(),
    quests: /* @__PURE__ */ new Set(),
    dialogues: /* @__PURE__ */ new Set(),
    items: /* @__PURE__ */ new Set(),
    removed: /* @__PURE__ */ new Set()
  };
  if (map.schema !== "wdw-map@1") problems.add(`map.json declares schema "${String(map.schema)}"`);
  if (terrain2.schema !== "wdw-terrain@1") problems.add(`terrain.json declares schema "${String(terrain2.schema)}"`);
  if (entities.schema !== "wdw-entities@1") problems.add(`entities.json declares schema "${String(entities.schema)}"`);
  if (files.triggers !== void 0 && files.triggers.schema !== "wdw-triggers@1") {
    problems.add(`triggers.json declares schema "${String(files.triggers.schema)}"`);
  }
  if (files.quests !== void 0 && files.quests.schema !== "wdw-quests@1") {
    problems.add(`quests.json declares schema "${String(files.quests.schema)}"`);
  }
  if (files.dialogues !== void 0 && files.dialogues.schema !== "wdw-dialogues@1") {
    problems.add(`dialogues.json declares schema "${String(files.dialogues.schema)}"`);
  }
  const w = map.size.w;
  const h = map.size.h;
  if (!isCount2(w) || !isCount2(h) || w < 1 || h < 1) problems.add("map.json needs a size of at least one tile");
  const legendKeys = Object.keys(terrain2.legend).sort();
  const legendIndex = new Map(legendKeys.map((char, index) => [char, index]));
  const tiles = legendKeys.map((char) => terrain2.legend[char]);
  if (tiles.length > NO_DECO) problems.add(`terrain legend has ${tiles.length} tiles, more than ${NO_DECO}`);
  const ground = readLayer(terrain2.ground, w, h, "terrain ground", problems, (char) => legendIndex.get(char) ?? null);
  const height = readLayer(terrain2.height, w, h, "terrain height", problems, (char) => {
    const digit = char.charCodeAt(0) - 48;
    return digit >= 0 && digit <= 9 ? digit : null;
  });
  const block = readLayer(terrain2.block, w, h, "terrain block", problems, (char) => char === "1" ? 1 : char === "0" ? 0 : null);
  const deco = readLayer(terrain2.deco, w, h, "terrain deco", problems, (char) => legendIndex.get(char) ?? null, true);
  if (terrain2.deco === void 0 || terrain2.deco.length === 0) deco.fill(NO_DECO);
  const units = checkDefs(defs2, problems);
  for (const id of Object.keys(defs2.items)) refs.items.add(id);
  const inBounds = (x, y) => isCount2(x) && isCount2(y) && x < w && y < h;
  const regions = {};
  for (const [id, region] of Object.entries(entities.regions)) {
    const [x0, y0, x1, y1] = region.rect;
    if (!inBounds(x0, y0) || !inBounds(x1, y1) || x1 < x0 || y1 < y0) {
      problems.add(`region "${id}" is not a rectangle inside the map`);
      continue;
    }
    regions[id] = region.rect;
  }
  const structures = [];
  for (const [id, placed] of Object.entries(entities.structures)) {
    const def = units[placed.def];
    if (def === void 0) problems.add(`structure "${id}" uses unknown unit def "${placed.def}"`);
    else if (!def.structure) problems.add(`structure "${id}" uses unit def "${placed.def}", which is not a structure`);
    if (!inBounds(placed.x, placed.y)) {
      problems.add(`structure "${id}" stands outside the map`);
      continue;
    }
    if (block[placed.y * w + placed.x] === BLOCKED) problems.add(`structure "${id}" stands on a blocked tile`);
    for (const tag of placed.tag ?? []) refs.tags.add(tag);
    structures.push({ id, def: placed.def, x: placed.x, y: placed.y, tags: placed.tag ?? [] });
  }
  const occupied = new Set(structures.map((s) => s.y * w + s.x));
  const placedUnits = [];
  const placedUnitIds = /* @__PURE__ */ new Set();
  for (const [id, placed] of Object.entries(entities.units)) {
    const def = units[placed.def];
    if (def === void 0) problems.add(`unit "${id}" uses unknown unit def "${placed.def}"`);
    else if (def.structure) problems.add(`unit "${id}" uses structure def "${placed.def}"`);
    if (!inBounds(placed.x, placed.y)) {
      problems.add(`unit "${id}" stands outside the map`);
      continue;
    }
    if (block[placed.y * w + placed.x] === BLOCKED || occupied.has(placed.y * w + placed.x)) {
      problems.add(`unit "${id}" stands on a tile it cannot stand on`);
    }
    if (placed.level !== void 0) checkNumber(`unit "${id}"`, "level", placed.level, BALANCE.level, problems);
    for (const [key, value] of Object.entries(placed.mods ?? {})) {
      if (!STAT_KEYS.includes(key)) problems.add(`unit "${id}" overrides an unknown stat ${key}`);
      else checkStat(`unit "${id}" override`, key, value, problems);
    }
    if (placed.dialogue !== void 0 && files.dialogues?.dialogues[placed.dialogue] === void 0) {
      problems.add(`unit "${id}" starts unknown dialogue "${placed.dialogue}"`);
    }
    for (const tag of placed.tag ?? []) {
      refs.tags.add(tag);
      if (placed.dormant === true) refs.dormantTags.add(tag);
    }
    placedUnitIds.add(id);
    placedUnits.push({
      id,
      def: placed.def,
      x: placed.x,
      y: placed.y,
      level: placed.level ?? 1,
      tags: placed.tag ?? [],
      mods: placed.mods ?? {},
      dormant: placed.dormant === true,
      dialogue: placed.dialogue ?? null
    });
  }
  const placedItems = [];
  for (const [id, placed] of Object.entries(entities.items)) {
    if (defs2.items[placed.def] === void 0) problems.add(`item "${id}" uses unknown item def "${placed.def}"`);
    if (!inBounds(placed.x, placed.y)) {
      problems.add(`item "${id}" lies outside the map`);
      continue;
    }
    if (placed.count !== void 0) checkNumber(`item "${id}"`, "count", placed.count, BALANCE.count, problems);
    placedItems.push({ id, def: placed.def, x: placed.x, y: placed.y, count: placed.count ?? 1 });
  }
  if (map.spawns.length === 0) problems.add("map.json needs at least one spawn");
  for (const spawn of map.spawns) {
    if (!inBounds(spawn.x, spawn.y)) {
      problems.add(`spawn "${spawn.id}" is outside the map`);
      continue;
    }
    if (block[spawn.y * w + spawn.x] === BLOCKED || occupied.has(spawn.y * w + spawn.x)) {
      problems.add(`spawn "${spawn.id}" is on a tile a hero cannot stand on`);
    }
  }
  if (map.party.heroes.length === 0) problems.add("map.json needs at least one hero");
  if (map.party.heroes.length > map.party.max) problems.add("map.json lists more heroes than the party allows");
  for (const hero of map.party.heroes) {
    const def = units[hero];
    if (def === void 0) problems.add(`map.json lists unknown hero def "${hero}"`);
    else if (def.structure) problems.add(`hero def "${hero}" is a structure`);
    else if (isCount2(def.stats.speed) && def.stats.speed < 1) problems.add(`hero def "${hero}" cannot move, so it has a speed of 0`);
  }
  checkRule(map.rules.win, refs, problems, "the win rule");
  checkRule(map.rules.lose, refs, problems, "the lose rule");
  const quests = files.quests?.quests ?? {};
  const dialogues = files.dialogues?.dialogues ?? {};
  const triggers = files.triggers?.triggers ?? [];
  for (const id of Object.keys(quests)) refs.quests.add(id);
  for (const id of Object.keys(dialogues)) refs.dialogues.add(id);
  for (const [id, quest] of Object.entries(quests)) {
    const owner = `quest "${id}"`;
    if (quest.giver !== void 0 && !placedUnitIds.has(quest.giver)) {
      problems.add(`${owner} is given by unknown unit "${quest.giver}"`);
    }
    for (const need of quest.requires ?? []) {
      if (quests[need] === void 0) problems.add(`${owner} requires unknown quest "${need}"`);
    }
    if (quest.objectives === void 0 || quest.objectives.length === 0) problems.add(`${owner} has no objectives`);
    quest.objectives?.forEach((objective, index) => checkObjective(`${owner} objective ${index}`, objective, refs, problems));
    quest.rewards?.forEach((reward, index) => {
      if (defs2.items[reward.item] === void 0) problems.add(`${owner} reward ${index} is unknown item "${reward.item}"`);
      if (reward.count !== void 0) checkNumber(`${owner} reward ${index}`, "count", reward.count, BALANCE.count, problems);
    });
  }
  for (const [id, dialogue] of Object.entries(dialogues)) {
    const owner = `dialogue "${id}"`;
    const nodeIds = Object.keys(dialogue.nodes ?? {});
    if (nodeIds.length === 0) problems.add(`${owner} has no nodes`);
    const start = dialogue.start ?? "start";
    if (dialogue.nodes?.[start] === void 0) problems.add(`${owner} has no node "${start}" to start from`);
    for (const [nodeId, node] of Object.entries(dialogue.nodes ?? {})) {
      if (node.speaker !== void 0 && !placedUnitIds.has(node.speaker)) {
        problems.add(`${owner} node "${nodeId}" is spoken by unknown unit "${node.speaker}"`);
      }
      checkActions(`${owner} node "${nodeId}"`, node.actions, refs, problems);
      for (const [index, option] of (node.options ?? []).entries()) {
        if (option.next !== void 0 && dialogue.nodes?.[option.next] === void 0) {
          problems.add(`${owner} node "${nodeId}" option ${index} leads to unknown node "${option.next}"`);
        }
        checkActions(`${owner} node "${nodeId}" option ${index}`, option.actions, refs, problems);
      }
    }
  }
  const triggerIds = /* @__PURE__ */ new Set();
  for (const [index, trigger] of triggers.entries()) {
    const owner = typeof trigger.id === "string" && trigger.id !== "" ? `trigger "${trigger.id}"` : `trigger ${index}`;
    if (typeof trigger.id !== "string" || trigger.id === "") problems.add(`trigger ${index} has no id`);
    else if (triggerIds.has(trigger.id)) problems.add(`${owner} is defined twice`);
    else triggerIds.add(trigger.id);
    checkEvent(owner, trigger.event, refs, problems);
    for (const [position, condition] of (trigger.when ?? []).entries()) {
      checkCondition(`${owner} condition ${position}`, condition, refs, problems);
    }
    if (trigger.actions === void 0 || trigger.actions.length === 0) problems.add(`${owner} has no actions`);
    checkActions(owner, trigger.actions, refs, problems);
  }
  const loaded = {
    id: map.id,
    name: map.name,
    w,
    h,
    seed: map.seed,
    tiles,
    ground,
    height,
    block,
    deco,
    spawns: map.spawns.map((spawn) => ({ id: spawn.id, x: spawn.x, y: spawn.y })),
    heroes: [...map.party.heroes],
    partyMax: map.party.max,
    rules: { win: map.rules.win, lose: map.rules.lose },
    env: { palette: map.env.palette, ...map.env.music === void 0 ? {} : { music: map.env.music } },
    units,
    skills: defs2.skills,
    items: defs2.items,
    triggers,
    quests,
    dialogues,
    placements: { units: placedUnits, items: placedItems, structures, regions }
  };
  for (const id of refs.regions) {
    if (regions[id] === void 0) problems.add(`something wants region "${id}", which the map does not define`);
  }
  checkQuestCycles(quests, problems);
  checkTriggerCycles(triggers, dialogues, problems);
  checkReachability(loaded, refs, problems);
  return { map: problems.all.length === 0 ? loaded : null, problems: problems.all };
}

// packages/mapkit/src/patch.ts
var FILE_KEYS = ["map", "terrain", "entities", "defs", "triggers", "quests", "dialogues"];
var STORY_KEYS = ["triggers", "quests", "dialogues"];
var FORBIDDEN = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
var PatchError = class extends Error {
};
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isNode(value) {
  return typeof value === "object" && value !== null;
}
function parsePath(path) {
  if (typeof path !== "string" || path === "") throw new PatchError("a patch needs a path");
  const parts = [];
  let index = 0;
  while (index < path.length) {
    let segment;
    if (path[index] === '"') {
      const end = path.indexOf('"', index + 1);
      if (end === -1) throw new PatchError(`"${path}" has a quote that is never closed`);
      segment = path.slice(index + 1, end);
      index = end + 1;
      if (index < path.length && path[index] !== ".") {
        throw new PatchError(`"${path}" mixes a quoted key with the rest of a segment`);
      }
    } else {
      const end = path.indexOf(".", index);
      segment = end === -1 ? path.slice(index) : path.slice(index, end);
      if (segment.includes('"')) throw new PatchError(`"${path}" has a quote in the middle of a segment`);
      index = end === -1 ? path.length : end;
    }
    if (segment === "") throw new PatchError(`"${path}" has an empty segment`);
    if (FORBIDDEN.has(segment)) throw new PatchError(`"${path}" names a key that cannot be written`);
    parts.push(segment);
    if (index < path.length) {
      index += 1;
      if (index === path.length) throw new PatchError(`"${path}" ends with a dot`);
    }
  }
  if (parts.length === 0) throw new PatchError(`"${path}" has no segments`);
  if (!FILE_KEYS.includes(parts[0])) {
    throw new PatchError(`"${path}" does not start with one of ${FILE_KEYS.join(", ")}`);
  }
  return parts;
}
function emptyFile(key) {
  switch (key) {
    case "triggers":
      return { schema: "wdw-triggers@1", triggers: [] };
    case "quests":
      return { schema: "wdw-quests@1", quests: {} };
    case "dialogues":
      return { schema: "wdw-dialogues@1", dialogues: {} };
    default:
      throw new PatchError(`"${key}" is not a file a patch may create`);
  }
}
function root(files, key, path, create) {
  const value = files[key];
  if (value !== void 0) return value;
  if (!create) throw new PatchError(`this map has no "${key}" file, so "${path}" cannot be read`);
  const fresh = emptyFile(key);
  files[key] = fresh;
  return fresh;
}
function step(node, key, path) {
  if (Array.isArray(node)) {
    const index = Number(key);
    if (!Number.isInteger(index) || index < 0 || index >= node.length) {
      throw new PatchError(`"${path}" has no item ${key}`);
    }
    const value = node[index];
    if (!isNode(value)) throw new PatchError(`"${path}" does not lead to an object or an array`);
    return value;
  }
  if (isRecord(node)) {
    const value = node[key];
    if (value === void 0) throw new PatchError(`"${path}" has no "${key}"`);
    if (!isNode(value)) throw new PatchError(`"${path}" does not lead to an object or an array`);
    return value;
  }
  throw new PatchError(`"${path}" does not lead to an object or an array`);
}
function applyOne(files, op) {
  if (!isRecord(op) || op.op !== "set" && op.op !== "remove") {
    throw new PatchError('every patch operation is { op: "set", path, value } or { op: "remove", path }');
  }
  const parts = parsePath(op.path);
  const head = parts[0];
  if (parts.length === 1) {
    if (op.op === "remove") throw new PatchError(`"${op.path}" names a whole file, which a patch never removes`);
    if (head === "map" || head === "terrain" || head === "entities" || head === "defs") {
      throw new PatchError(`"${op.path}" names a whole file; patch the fields inside it`);
    }
    ;
    files[head] = op.value;
    return;
  }
  const parentPath = parts.slice(0, -1).join(".");
  let node = root(files, head, op.path, op.op === "set");
  for (const key2 of parts.slice(1, -1)) node = step(node, key2, parentPath);
  const key = parts[parts.length - 1];
  if (Array.isArray(node)) {
    const index = Number(key);
    if (!Number.isInteger(index) || index < 0 || index > node.length) {
      throw new PatchError(`"${op.path}" has no item ${key}, and an array only takes one more at its end`);
    }
    if (op.op === "remove") {
      if (index === node.length) throw new PatchError(`"${op.path}" has no item ${key}`);
      node.splice(index, 1);
      return;
    }
    node[index] = op.value;
    return;
  }
  if (!isRecord(node)) throw new PatchError(`"${parentPath}" is not an object or an array`);
  if (op.op === "remove") {
    if (node[key] === void 0) throw new PatchError(`"${op.path}" has no "${key}" to remove`);
    delete node[key];
    return;
  }
  node[key] = op.value;
}
function applyPatch(files, ops) {
  const next = structuredClone(files);
  for (const op of ops) applyOne(next, op);
  return next;
}

// packages/mapkit/src/scaffold.ts
var MAP_ID = /^[a-z0-9-]+$/;
var AREA_WIDTH = 9;
var GAP = 1;
var HEIGHT = 15;
var DOOR_ROW = 7;
var THEMES = {
  meadow: { base: "grass", accent: "sand", palette: "meadow" },
  desert: { base: "sand", accent: "path", palette: "desert" },
  harbor: { base: "sand", accent: "water", palette: "harbor" },
  ruins: { base: "path", accent: "grass", palette: "ruins" },
  snow: { base: "sand", accent: "water", palette: "snow" }
};
var TUNING = {
  easy: {
    slime: { hp: 24, atk: 4 },
    guard: { hp: 55, atk: 8 },
    boss: { hp: 140, atk: 12 },
    guardLevel: () => 1,
    bossLevel: 2,
    guardsPerArea: 2,
    potionsPerArea: 3
  },
  normal: {
    slime: { hp: 30, atk: 5 },
    guard: { hp: 70, atk: 10 },
    boss: { hp: 180, atk: 14 },
    guardLevel: (area) => Math.min(3, 1 + area),
    bossLevel: 3,
    guardsPerArea: 3,
    potionsPerArea: 2
  },
  hard: {
    slime: { hp: 36, atk: 6 },
    guard: { hp: 85, atk: 12 },
    boss: { hp: 220, atk: 16 },
    guardLevel: (area) => Math.min(3, 1 + area),
    bossLevel: 3,
    guardsPerArea: 3,
    potionsPerArea: 3
  }
};
var SLOTS = [
  [2, 3],
  [6, 3],
  [4, 4],
  [7, 5],
  [3, 6],
  [6, 6],
  [2, 9],
  [5, 9],
  [7, 10],
  [3, 11],
  [6, 12],
  [4, 12]
];
var BOSS_SLOTS = [[7, 2], [7, 12], [7, 7]];
var ITEM_SLOTS = [
  [1, 2],
  [4, 10],
  [2, 12],
  [1, 13],
  [8, 6],
  [4, 2],
  [6, 13],
  [2, 6]
];
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = state + 1831565813 >>> 0;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}
function shuffled(items, next) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.floor(next() * (index + 1));
    const kept = copy[index];
    copy[index] = copy[swap];
    copy[swap] = kept;
  }
  return copy;
}
function clamp(value, low, high, fallback) {
  if (value === void 0 || !Number.isInteger(value)) return fallback;
  return Math.min(high, Math.max(low, value));
}
function text(value, zh, en) {
  return value ?? { zh, en };
}
function defs(brief, tuning, bossCount) {
  const share = 1 / bossCount ** 0.75;
  return {
    units: {
      "base.humanoid": {
        name: { zh: "\u4EBA\u5F62", en: "Humanoid" },
        stats: { hp: 60, atk: 8, def: 2, speed: 3, range: 1, attackInterval: 20 },
        faction: "neutral",
        ai: "none"
      },
      "unit.hero.guardian": {
        base: "base.humanoid",
        name: text(brief.hero, "\u5B88\u706F\u4EBA", "The Keeper"),
        stats: { hp: 150, atk: 12, def: 3, speed: 4, range: 1, attackInterval: 14 },
        skills: ["skill.slash", "skill.mend", "skill.shockwave"],
        faction: "party",
        art: { palette: "keeper" }
      },
      "unit.slime": {
        base: "base.humanoid",
        name: { zh: "\u6F6E\u6CE5", en: "Tide Ooze" },
        stats: { hp: tuning.slime.hp, atk: tuning.slime.atk, def: 0, speed: 2, range: 1, attackInterval: 20 },
        faction: "hostile",
        ai: "guard",
        art: { palette: "ooze" }
      },
      "unit.guard": {
        base: "base.humanoid",
        name: { zh: "\u5931\u843D\u5B88\u536B", en: "Lost Guard" },
        stats: { hp: tuning.guard.hp, atk: tuning.guard.atk, def: 2, speed: 3, range: 1, attackInterval: 18 },
        faction: "hostile",
        ai: "guard",
        art: { palette: "rust" }
      },
      "unit.captain": {
        base: "base.humanoid",
        name: text(brief.boss, "\u9996\u9886", "The Boss"),
        stats: {
          hp: Math.round(tuning.boss.hp * share),
          atk: Math.round(tuning.boss.atk * share),
          def: 4,
          speed: 3,
          range: 1,
          attackInterval: 20
        },
        faction: "hostile",
        ai: "guard",
        art: { palette: "captain" }
      },
      "unit.apprentice": {
        base: "base.humanoid",
        name: text(brief.guide, "\u5411\u5BFC", "The Guide"),
        stats: { hp: 60, atk: 0, def: 0, speed: 0, range: 0, attackInterval: 20 },
        faction: "party",
        ai: "none",
        art: { palette: "apprentice" }
      },
      "struct.gate": {
        base: "base.humanoid",
        name: { zh: "\u95F8\u95E8", en: "Gate" },
        stats: { hp: 200, atk: 0, def: 10, speed: 0, range: 0, attackInterval: 20 },
        faction: "neutral",
        structure: true,
        art: { palette: "gate" }
      }
    },
    skills: {
      "skill.slash": {
        name: { zh: "\u91CD\u65A9", en: "Heavy Slash" },
        cooldown: 40,
        range: 1,
        target: "unit",
        effects: [{ kind: "damage", amount: 20, scalePpm: 1e4 }]
      },
      "skill.mend": {
        name: { zh: "\u81EA\u6211\u4FEE\u590D", en: "Mend" },
        cooldown: 120,
        range: 0,
        target: "self",
        effects: [{ kind: "heal", amount: 45 }]
      },
      "skill.shockwave": {
        name: { zh: "\u9707\u8361\u6CE2", en: "Shockwave" },
        cooldown: 100,
        range: 0,
        target: "aoe",
        radius: 2,
        effects: [
          { kind: "damage", amount: 15, scalePpm: 5e3 },
          { kind: "buff", buff: "slow", ticks: 60 }
        ]
      }
    },
    items: {
      "item.potion": {
        name: { zh: "\u6CBB\u7597\u836F\u5242", en: "Healing Tonic" },
        type: "consumable",
        effects: [{ kind: "heal", amount: 50 }]
      },
      "item.blade": {
        name: { zh: "\u65E7\u5251", en: "Old Blade" },
        type: "equipment",
        equip: { atk: 4 }
      }
    }
  };
}
function terrain(areas, theme, next) {
  const w = areas * (AREA_WIDTH + GAP) + 1;
  const ground = [];
  const block = [];
  for (let y = 0; y < HEIGHT; y++) {
    let groundRow = "";
    let blockRow = "";
    for (let x = 0; x < w; x++) {
      const border = x === 0 || y === 0 || x === w - 1 || y === HEIGHT - 1;
      const column = (x - 1) % (AREA_WIDTH + GAP);
      const wall = !border && x !== w - 1 && column === AREA_WIDTH;
      const door = wall && y === DOOR_ROW;
      const road = y === DOOR_ROW && !border && !wall;
      if (border || wall && !door) {
        groundRow += "#";
        blockRow += "1";
        continue;
      }
      blockRow += "0";
      if (door || road) groundRow += ":";
      else groundRow += next() < 0.12 ? "," : ".";
    }
    ground.push(groundRow);
    block.push(blockRow);
  }
  return {
    schema: "wdw-terrain@1",
    legend: { ".": theme.base, ",": theme.accent, ":": "path", "~": "water", "#": "cliff" },
    ground,
    height: ground.map((row) => "0".repeat(row.length)),
    block
  };
}
function scaffoldMap(brief) {
  if (!MAP_ID.test(brief.id)) throw new Error(`"${brief.id}" is not a usable map id`);
  const areas = clamp(brief.areas, 2, 6, 3);
  const bossCount = clamp(brief.bosses, 1, 3, 1);
  const difficulty = brief.difficulty ?? "normal";
  const tuning = TUNING[difficulty];
  const theme = THEMES[brief.theme ?? "meadow"];
  const seed = Number.isInteger(brief.seed) ? brief.seed : 1;
  const next = random(seed);
  const w = areas * (AREA_WIDTH + GAP) + 1;
  const areaX = (area) => 1 + area * (AREA_WIDTH + GAP);
  const taken = /* @__PURE__ */ new Set();
  const claim = (x, y) => {
    const key = y * w + x;
    if (taken.has(key)) throw new Error(`tile ${x},${y} is taken twice`);
    taken.add(key);
    return { x, y };
  };
  const free = (x0, slots) => {
    for (const [dx, y] of slots) {
      if (!taken.has(y * w + x0 + dx)) return claim(x0 + dx, y);
    }
    throw new Error("the template ran out of free tiles");
  };
  const spawn = claim(areaX(0) + 1, DOOR_ROW);
  const guide = free(areaX(0), SLOTS);
  const last = areaX(areas - 1);
  const units = {
    "u.guide": { def: "unit.apprentice", ...guide, dialogue: "d.intro" }
  };
  const items = {};
  const structures = {};
  const bossTags = [];
  for (let index = 0; index < bossCount; index++) {
    const tag = `boss-${index + 1}`;
    bossTags.push(tag);
    units[`u.boss-${index + 1}`] = { def: "unit.captain", ...free(last, BOSS_SLOTS), level: tuning.bossLevel, tag: [tag] };
  }
  for (let area = 0; area < areas; area++) {
    const x0 = areaX(area);
    const lastArea = area === areas - 1;
    const guards = lastArea ? Math.min(2, tuning.guardsPerArea) : tuning.guardsPerArea;
    const potions = tuning.potionsPerArea + (lastArea ? bossCount : 0);
    const slots = shuffled(SLOTS, next);
    for (let index = 0; index < guards; index++) {
      units[`u.a${area}.guard-${index + 1}`] = {
        def: area === 0 ? "unit.slime" : "unit.guard",
        ...free(x0, slots),
        level: tuning.guardLevel(area),
        tag: [`a${area}-guard`]
      };
    }
    for (let index = 0; index < potions; index++) {
      items[`i.a${area}.potion-${index + 1}`] = { def: "item.potion", ...free(x0, ITEM_SLOTS), count: 1 };
    }
    if (!lastArea) {
      structures[`s.gate-${area}`] = { def: "struct.gate", ...claim(x0 + AREA_WIDTH, DOOR_ROW), tag: [`gate-${area}`] };
    }
  }
  items["i.blade"] = { def: "item.blade", ...free(areaX(0), ITEM_SLOTS), count: 1 };
  const entities = {
    schema: "wdw-entities@1",
    units,
    items,
    structures,
    regions: { "r.final": { rect: [last + 4, 2, last + AREA_WIDTH - 1, HEIGHT - 3] } }
  };
  const quests = {};
  const triggers = [{
    id: "t.start",
    event: { kind: "start" },
    actions: [{ kind: "quest", quest: "q.area-0", state: "active" }]
  }];
  for (let area = 0; area < areas; area++) {
    quests[`q.area-${area}`] = {
      name: { zh: `\u7B2C ${area + 1} \u533A`, en: `Area ${area + 1}` },
      text: {
        zh: `\u6E05\u6389\u7B2C ${area + 1} \u533A\u7684\u5B88\u536B\uFF0C\u901A\u5F80\u4E0B\u4E00\u533A\u7684\u95F8\u95E8\u624D\u4F1A\u6253\u5F00\u3002`,
        en: `Clear the guards of area ${area + 1} to open the gate to the next one.`
      },
      ...area === 0 ? { giver: "u.guide" } : {},
      ...area === 0 ? {} : { requires: [`q.area-${area - 1}`] },
      objectives: [{
        kind: "kill",
        tag: `a${area}-guard`,
        text: { zh: `\u51FB\u8D25\u7B2C ${area + 1} \u533A\u7684\u5B88\u536B`, en: `Defeat the guards of area ${area + 1}` }
      }],
      rewards: [{ item: "item.potion", count: 1 }]
    };
    if (area < areas - 1) {
      triggers.push({
        id: `t.gate-${area}`,
        event: { kind: "quest", quest: `q.area-${area}`, state: "done" },
        actions: [
          { kind: "remove", tag: `gate-${area}` },
          { kind: "quest", quest: `q.area-${area + 1}`, state: "active" }
        ]
      });
    }
  }
  quests["q.boss"] = {
    name: text(brief.goal, "\u51FB\u8D25\u9996\u9886", "Defeat the Boss"),
    requires: [`q.area-${areas - 1}`],
    objectives: bossTags.map((tag) => ({ kind: "kill", tag })),
    rewards: [{ item: "item.potion", count: 2 }]
  };
  triggers.push({
    id: "t.boss",
    event: { kind: "quest", quest: `q.area-${areas - 1}`, state: "done" },
    actions: [{ kind: "quest", quest: "q.boss", state: "active" }]
  });
  const intro = text(brief.intro, "\u524D\u9762\u6BCF\u4E00\u9053\u95F8\u95E8\u90FD\u6709\u5B88\u536B\u5B88\u7740\uFF0C\u6E05\u6389\u4ED6\u4EEC\uFF0C\u95E8\u624D\u4F1A\u5F00\u3002", "Guards hold every gate ahead. Clear them and the way opens.");
  const dialogues = {
    "d.intro": {
      nodes: {
        start: {
          speaker: "u.guide",
          text: intro,
          options: [{ text: { zh: "\u6211\u8FD9\u5C31\u51FA\u53D1\u3002", en: "I am on my way." }, next: "gift" }]
        },
        gift: {
          speaker: "u.guide",
          text: { zh: "\u5E26\u4E0A\u8FD9\u4E2A\uFF0C\u8DEF\u4E0A\u7528\u5F97\u7740\u3002", en: "Take this. You will need it." },
          actions: [{ kind: "give", item: "item.potion", count: 1 }],
          options: [{ text: { zh: "\u591A\u8C22\u3002", en: "Thank you." } }]
        }
      }
    }
  };
  const map = {
    schema: "wdw-map@1",
    id: brief.id,
    name: brief.name,
    size: { w, h: HEIGHT },
    seed,
    party: { max: 4, heroes: ["unit.hero.guardian"] },
    spawns: [{ id: "start", x: spawn.x, y: spawn.y }],
    rules: {
      win: { kind: "all-of", of: bossTags.map((tag) => ({ kind: "kill", tag })) },
      lose: { kind: "party-wiped" }
    },
    env: { palette: theme.palette, music: "calm" }
  };
  return {
    map,
    terrain: terrain(areas, theme, next),
    entities,
    defs: defs(brief, tuning, bossCount),
    triggers: { schema: "wdw-triggers@1", triggers },
    quests: { schema: "wdw-quests@1", quests },
    dialogues: { schema: "wdw-dialogues@1", dialogues }
  };
}

// packages/mapkit/src/preview.ts
var TILE_COLORS = {
  grass: 12576944,
  sand: 16180152,
  path: 15258530,
  water: 10148082,
  cliff: 9279918
};
function tileColor(name2) {
  const known = TILE_COLORS[name2];
  if (known !== void 0) return known;
  let hash = 0;
  for (const char of name2) hash = (hash * 31 + char.charCodeAt(0)) % 16777215;
  return hash;
}
function hex(color) {
  return `#${color.toString(16).padStart(6, "0")}`;
}
function factionOf(units, id) {
  let current = id;
  for (let depth = 0; current !== void 0 && depth < 16; depth++) {
    const def = units[current];
    if (def === void 0) return "neutral";
    if (def.faction !== void 0) return def.faction;
    current = def.base;
  }
  return "neutral";
}
function previewOf(files) {
  const { w, h } = files.map.size;
  const ground = [];
  for (let y = 0; y < h; y++) {
    const row = files.terrain.ground[y] ?? "";
    for (let x = 0; x < w; x++) {
      const name2 = files.terrain.legend[row[x] ?? ""];
      ground.push(hex(name2 === void 0 ? 2105376 : tileColor(name2)));
    }
  }
  const marks = [];
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  for (const spawn of files.map.spawns) {
    if (inside(spawn.x, spawn.y)) marks.push({ x: spawn.x, y: spawn.y, kind: "spawn" });
  }
  for (const unit of Object.values(files.entities.units)) {
    if (inside(unit.x, unit.y)) marks.push({ x: unit.x, y: unit.y, kind: factionOf(files.defs.units, unit.def) });
  }
  for (const structure of Object.values(files.entities.structures)) {
    if (inside(structure.x, structure.y)) marks.push({ x: structure.x, y: structure.y, kind: "structure" });
  }
  for (const item of Object.values(files.entities.items)) {
    if (inside(item.x, item.y)) marks.push({ x: item.x, y: item.y, kind: "item" });
  }
  const regions = Object.entries(files.entities.regions).filter(([, region]) => Array.isArray(region?.rect) && region.rect.length === 4).map(([id, region]) => ({ id, rect: region.rect }));
  return { w, h, ground, marks, regions };
}

// packages/sim/src/constants.ts
var TILE = 256;
var TICKS_PER_SECOND = 20;
var PPM = 1e4;
var GUARD_AGGRO = 5 * TILE;
var GUARD_LEASH = 9 * TILE;
var CHASE_AGGRO = 8 * TILE;
var CHASE_LEASH = 16 * TILE;
var PICKUP_RANGE = TILE / 2;
var TALK_RANGE = 2 * TILE;

// packages/sim/src/path.ts
var STRAIGHT = TILE;
var DIAGONAL = 362;
var NEIGHBOURS2 = [
  [0, -1, STRAIGHT],
  [1, 0, STRAIGHT],
  [0, 1, STRAIGHT],
  [-1, 0, STRAIGHT],
  [-1, -1, DIAGONAL],
  [1, -1, DIAGONAL],
  [1, 1, DIAGONAL],
  [-1, 1, DIAGONAL]
];
function findPath(grid, from, to) {
  if (from === to) return [];
  if (to < 0 || to >= grid.w * grid.h || grid.block[to] !== 0) return null;
  const size = grid.w * grid.h;
  const cost = new Int32Array(size).fill(-1);
  const came = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const goalX = to % grid.w;
  const goalY = (to - goalX) / grid.w;
  const estimate = (tile) => {
    const x = tile % grid.w;
    const y = (tile - x) / grid.w;
    const dx = Math.abs(x - goalX);
    const dy = Math.abs(y - goalY);
    return STRAIGHT * Math.max(dx, dy) + (DIAGONAL - STRAIGHT) * Math.min(dx, dy);
  };
  const open = [from];
  cost[from] = 0;
  while (open.length > 0) {
    let best = 0;
    for (let i = 1; i < open.length; i++) {
      const a = open[i];
      const b = open[best];
      const fa = cost[a] + estimate(a);
      const fb = cost[b] + estimate(b);
      if (fa < fb || fa === fb && (estimate(a) < estimate(b) || estimate(a) === estimate(b) && a < b)) best = i;
    }
    const current = open[best];
    open.splice(best, 1);
    if (current === to) break;
    closed[current] = 1;
    const x = current % grid.w;
    const y = (current - x) / grid.w;
    for (const [dx, dy, step2] of NEIGHBOURS2) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
      const next = ny * grid.w + nx;
      if (closed[next] === 1 || !canStep(grid, current, next, dx !== 0 && dy !== 0)) continue;
      const candidate = cost[current] + step2;
      if (cost[next] !== -1 && cost[next] <= candidate) continue;
      cost[next] = candidate;
      came[next] = current;
      if (!open.includes(next)) open.push(next);
    }
  }
  if (cost[to] === -1) return null;
  const path = [];
  for (let tile = to; tile !== from; tile = came[tile]) path.unshift(tile);
  return path;
}

// packages/sim/src/story.ts
var MAX_SIGNALS = 64;
var Story = class {
  quests = /* @__PURE__ */ new Map();
  flags = /* @__PURE__ */ new Map();
  talked = /* @__PURE__ */ new Set();
  spawned = /* @__PURE__ */ new Set();
  open = null;
  queue = [];
  /** Which heroes stood in which watched region last tick. */
  inside = /* @__PURE__ */ new Map();
  watched;
  world;
  constructor(world, saved) {
    this.world = world;
    const { map } = world;
    for (const [id, quest] of Object.entries(map.quests)) {
      this.quests.set(id, { state: "locked", objectives: quest.objectives.map(() => false) });
    }
    const regions = /* @__PURE__ */ new Set();
    for (const trigger of map.triggers) {
      if (trigger.event.kind === "reach") regions.add(trigger.event.region);
    }
    for (const quest of Object.values(map.quests)) {
      for (const objective of quest.objectives) {
        if (objective.kind === "reach") regions.add(objective.region);
      }
    }
    this.watched = [...regions].filter((region) => map.placements.regions[region] !== void 0);
    if (saved === void 0) return;
    for (const [id, progress] of Object.entries(saved.quests)) {
      const quest = map.quests[id];
      if (quest === void 0) continue;
      this.quests.set(id, {
        state: progress.state,
        objectives: quest.objectives.map((_, index) => progress.objectives[index] === true)
      });
    }
    for (const [flag, value] of Object.entries(saved.flags)) this.flags.set(flag, value);
    for (const id of saved.talked) this.talked.add(id);
    for (const id of saved.spawned) this.spawned.add(id);
    this.open = saved.dialogue === null ? null : { ...saved.dialogue };
    this.trackRegions(false);
  }
  /** The map has just been populated: wake the triggers that listen for the start. */
  begin() {
    this.queue.push({ kind: "start" });
  }
  signal(signal) {
    this.queue.push(signal);
  }
  /** Whether everything carrying `tag` has been killed; false while nothing carries it. */
  dead(tag) {
    let seen = false;
    for (const entity of this.world.list()) {
      if (!entity.tags.includes(tag)) continue;
      seen = true;
      if (entity.alive) return false;
    }
    return seen;
  }
  /** Once per tick: notice what the heroes walked into, settle quests, then run the triggers. */
  update() {
    this.trackRegions(true);
    this.checkObjectives();
    this.drain();
  }
  view() {
    return {
      quests: [...this.quests].map(([id, progress]) => ({
        id,
        state: progress.state,
        objectives: [...progress.objectives]
      })),
      dialogue: this.open === null ? null : { ...this.open }
    };
  }
  state() {
    return {
      quests: Object.fromEntries([...this.quests].map(([id, progress]) => [
        id,
        { state: progress.state, objectives: [...progress.objectives] }
      ])),
      flags: Object.fromEntries(this.flags),
      talked: [...this.talked],
      spawned: [...this.spawned],
      dialogue: this.open === null ? null : { ...this.open }
    };
  }
  /** Open a dialogue at its first node. Fails while another one is open. */
  openDialogue(id) {
    if (this.open !== null) return false;
    const dialogue = this.world.map.dialogues[id];
    if (dialogue === void 0) return false;
    const node = dialogue.start ?? "start";
    if (dialogue.nodes[node] === void 0) return false;
    this.open = { id, node };
    this.world.emit({ t: "dialogue", dialogue: id, node });
    this.enter(id, node);
    return true;
  }
  /** Answer the open dialogue; returns false when there is nothing to answer that way. */
  choose(option) {
    const open = this.open;
    if (open === null) return false;
    const dialogue = this.world.map.dialogues[open.id];
    const node = dialogue.nodes[open.node];
    if (node === void 0) {
      this.close();
      return true;
    }
    const options = node.options ?? [];
    if (options.length === 0) {
      if (option !== void 0) return false;
      this.close();
      return true;
    }
    if (option === void 0 || !Number.isInteger(option) || option < 0 || option >= options.length) return false;
    const chosen = options[option];
    for (const action of chosen.actions ?? []) this.run(action);
    if (chosen.next === void 0 || dialogue.nodes[chosen.next] === void 0) {
      this.close();
      return true;
    }
    this.open = { id: open.id, node: chosen.next };
    this.world.emit({ t: "dialogue", dialogue: open.id, node: chosen.next });
    this.enter(open.id, chosen.next);
    return true;
  }
  close() {
    const open = this.open;
    if (open === null) return;
    this.open = null;
    this.talked.add(open.id);
    this.world.emit({ t: "dialogue-end", dialogue: open.id });
  }
  enter(id, node) {
    for (const action of this.world.map.dialogues[id].nodes[node]?.actions ?? []) this.run(action);
  }
  trackRegions(announce) {
    for (const region of this.watched) {
      const [x0, y0, x1, y1] = this.world.map.placements.regions[region];
      const now = /* @__PURE__ */ new Set();
      for (const entity of this.world.list()) {
        if (!entity.alive || entity.kind !== "hero") continue;
        const x = Math.floor(entity.x / TILE);
        const y = Math.floor(entity.y / TILE);
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) now.add(entity.id);
      }
      const before = this.inside.get(region) ?? /* @__PURE__ */ new Set();
      if (announce) {
        for (const id of now) {
          if (!before.has(id)) this.queue.push({ kind: "reach", region });
        }
      }
      this.inside.set(region, now);
    }
  }
  checkObjectives() {
    for (const [id, progress] of this.quests) {
      if (progress.state !== "active") continue;
      const quest = this.world.map.quests[id];
      quest.objectives.forEach((objective, index) => {
        if (progress.objectives[index] === true || !this.met(objective)) return;
        progress.objectives[index] = true;
        this.world.emit({ t: "objective", quest: id, index });
      });
      if (progress.objectives.every((done) => done)) this.setQuest(id, "done");
    }
  }
  met(objective) {
    switch (objective.kind) {
      case "kill":
        return this.dead(objective.tag);
      case "reach":
        return this.heroesIn(objective.region);
      case "pickup":
        return this.world.list().some((entity) => entity.alive && entity.kind === "hero" && entity.inventory.some((entry) => entry.def === objective.item));
      case "talk":
        return this.talked.has(objective.dialogue);
    }
  }
  heroesIn(region) {
    const rect = this.world.map.placements.regions[region];
    if (rect === void 0) return false;
    const [x0, y0, x1, y1] = rect;
    return this.world.list().some((entity) => {
      if (!entity.alive || entity.kind !== "hero") return false;
      const x = Math.floor(entity.x / TILE);
      const y = Math.floor(entity.y / TILE);
      return x >= x0 && x <= x1 && y >= y0 && y <= y1;
    });
  }
  setQuest(id, state) {
    const progress = this.quests.get(id);
    const quest = this.world.map.quests[id];
    if (progress === void 0 || quest === void 0) return;
    if (state === "active") {
      if (progress.state !== "locked") return;
      if (!(quest.requires ?? []).every((need) => this.quests.get(need)?.state === "done")) return;
      progress.state = "active";
      this.announce(id, "active");
      return;
    }
    if (progress.state === "done") return;
    progress.state = "done";
    progress.objectives = progress.objectives.map(() => true);
    for (const reward of quest.rewards ?? []) this.world.give(reward.item, reward.count ?? 1);
    this.announce(id, "done");
  }
  announce(quest, state) {
    this.world.emit({ t: "quest", quest, state });
    this.queue.push({ kind: "quest", quest, state });
  }
  run(action) {
    switch (action.kind) {
      case "spawn":
        for (const placed of this.world.map.placements.units) {
          if (!placed.dormant || !placed.tags.includes(action.tag) || this.spawned.has(placed.id)) continue;
          this.spawned.add(placed.id);
          this.world.spawn(placed);
        }
        return;
      case "remove":
        this.world.removeTag(action.tag);
        return;
      case "flag":
        this.flags.set(action.flag, action.value);
        return;
      case "quest":
        this.setQuest(action.quest, action.state);
        return;
      case "dialogue":
        this.openDialogue(action.dialogue);
        return;
      case "give":
        this.world.give(action.item, action.count ?? 1);
        return;
    }
  }
  holds(condition) {
    switch (condition.kind) {
      case "quest":
        return this.quests.get(condition.quest)?.state === condition.state;
      case "flag":
        return (this.flags.get(condition.flag) ?? false) === (condition.value ?? true);
      case "dead":
        return this.dead(condition.tag);
      case "alive":
        return this.world.list().some((entity) => entity.alive && entity.tags.includes(condition.tag));
    }
  }
  drain() {
    let processed = 0;
    while (this.queue.length > 0) {
      if (++processed > MAX_SIGNALS) {
        throw new Error(`the triggers of map "${this.world.map.id}" did not settle within ${MAX_SIGNALS} signals`);
      }
      const signal = this.queue.shift();
      const key = eventKey(signal);
      for (const trigger of this.world.map.triggers) {
        if (eventKey(trigger.event) !== key) continue;
        if (!(trigger.when ?? []).every((condition) => this.holds(condition))) continue;
        for (const action of trigger.actions) this.run(action);
      }
    }
  }
};

// packages/sim/src/sim.ts
var AROUND = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1]
];
function tileX(tile, w) {
  return tile % w * TILE + TILE / 2;
}
function tileY(tile, w) {
  return Math.floor(tile / w) * TILE + TILE / 2;
}
function tileOf(x, y, w) {
  return Math.floor(y / TILE) * w + Math.floor(x / TILE);
}
function distanceSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
function statsFor(def, level, mods) {
  const scale = 100 + 10 * (level - 1);
  const base = { ...def.stats, ...mods };
  return {
    hp: Math.floor(base.hp * scale / 100),
    atk: Math.floor(base.atk * scale / 100),
    def: base.def,
    speed: base.speed,
    range: base.range,
    attackInterval: base.attackInterval
  };
}
function speedPerTick(tilesPerSecond) {
  return tilesPerSecond <= 0 ? 0 : Math.max(1, Math.floor(tilesPerSecond * TILE / TICKS_PER_SECOND));
}
function damageOf(raw, target) {
  const reduced = Math.max(1, raw - target.armor);
  return target.buffs.some((buff) => buff.kind === "fortify") ? Math.max(1, reduced >> 1) : reduced;
}
var Simulation = class {
  map;
  grid;
  story;
  entities = [];
  byId = /* @__PURE__ */ new Map();
  nextId = 1;
  now = 0;
  state = "playing";
  events = [];
  constructor(map, options = {}) {
    this.map = map;
    this.grid = { w: map.w, h: map.h, block: new Uint8Array(map.w * map.h), height: map.height };
    if (options.save === void 0) this.populate(options.party ?? map.heroes);
    else this.restore(options.save);
    this.story = new Story(this, options.save?.story);
    if (options.save === void 0) this.story.begin();
  }
  get tick() {
    return this.now;
  }
  get status() {
    return this.state;
  }
  /** Every entity the map created, in creation order. Read-only for callers. */
  list() {
    return this.entities;
  }
  /** The quests and the open dialogue, without draining the event queue. */
  storyView() {
    return this.story.view();
  }
  /** Advance one tick, applying `commands` first. */
  step(commands) {
    if (this.state === "playing") {
      for (const command of commands) this.command(command);
      for (const entity of this.entities) this.update(entity);
      this.story.update();
      this.checkRules();
    }
    this.now++;
  }
  /** Put a dormant placement onto the map; the story layer asks for this. */
  spawn(placed) {
    const def = this.map.units[placed.def];
    if (def === void 0) return;
    this.spawnUnit(
      placed.def,
      "unit",
      def.faction,
      placed.y * this.map.w + placed.x,
      placed.level,
      placed.mods,
      placed.tags,
      placed.dialogue
    );
  }
  /** Take every living thing carrying `tag` off the map, without it counting as killed. */
  removeTag(tag) {
    const kept = this.entities.filter((entity) => {
      if (!entity.alive || !entity.tags.includes(tag)) return true;
      this.byId.delete(entity.id);
      return false;
    });
    if (kept.length === this.entities.length) return;
    this.entities = kept;
    this.refreshBlocked();
  }
  /** Put an item into the first living hero's bag. */
  give(item, count) {
    const hero = this.entities.find((entity) => entity.alive && entity.kind === "hero");
    if (hero === void 0 || this.map.items[item] === void 0) return;
    const slot = hero.inventory.find((entry) => entry.def === item);
    if (slot === void 0) hero.inventory.push({ def: item, count });
    else slot.count += count;
    this.equip(hero, item);
    this.events.push({ t: "pickup", actor: hero.id, item, count });
  }
  emit(event) {
    this.events.push(event);
  }
  snapshot() {
    const entities = [];
    let hero = 0;
    for (const entity of this.entities) {
      if (!entity.alive) continue;
      if (entity.kind === "hero" && hero === 0) hero = entity.id;
      const view = {
        id: entity.id,
        def: entity.def,
        kind: entity.kind,
        faction: entity.faction,
        x: entity.x,
        y: entity.y,
        hp: entity.hp,
        maxHp: entity.maxHp,
        alive: entity.alive,
        level: entity.level,
        buffs: entity.buffs.map((buff) => buff.kind)
      };
      if (entity.kind === "hero") {
        view.cooldowns = { ...entity.cooldowns };
        view.inventory = entity.inventory.map((entry) => ({ ...entry }));
      }
      if (entity.kind === "item") view.count = entity.count;
      if (entity.dialogue !== null) view.dialogue = entity.dialogue;
      entities.push(view);
    }
    const events = this.events;
    this.events = [];
    return { tick: this.now, status: this.state, hero, entities, events, story: this.story.view() };
  }
  save() {
    return {
      v: 2,
      map: this.map.id,
      tick: this.now,
      nextId: this.nextId,
      status: this.state,
      entities: JSON.parse(JSON.stringify(this.entities)),
      story: this.story.state()
    };
  }
  restore(save) {
    if (save.v !== 2 || save.map !== this.map.id) {
      throw new Error(`save file does not belong to map "${this.map.id}"`);
    }
    this.entities = JSON.parse(JSON.stringify(save.entities));
    this.byId.clear();
    for (const entity of this.entities) this.byId.set(entity.id, entity);
    this.nextId = save.nextId;
    this.now = save.tick;
    this.state = save.status;
    this.refreshBlocked();
  }
  populate(party) {
    const { map } = this;
    this.grid.block.set(map.block);
    for (const placed of map.placements.structures) {
      this.grid.block[placed.y * map.w + placed.x] = 1;
    }
    const taken = /* @__PURE__ */ new Set();
    party.forEach((def, index) => {
      const spawn = map.spawns[index % map.spawns.length];
      const tile = this.freeTile(spawn.y * map.w + spawn.x, taken);
      taken.add(tile);
      this.spawnUnit(def, "hero", "party", tile, 1, {}, [], null);
    });
    for (const placed of map.placements.structures) {
      this.spawnUnit(placed.def, "structure", map.units[placed.def].faction, placed.y * map.w + placed.x, 1, {}, placed.tags, null);
    }
    for (const placed of map.placements.units) {
      if (placed.dormant) continue;
      const def = map.units[placed.def];
      this.spawnUnit(placed.def, "unit", def.faction, placed.y * map.w + placed.x, placed.level, placed.mods, placed.tags, placed.dialogue);
    }
    for (const placed of map.placements.items) {
      this.spawnItem(placed.def, placed.y * map.w + placed.x, placed.count);
    }
    this.refreshBlocked();
  }
  /** `tile` itself, or the nearest walkable tile no other party member stands on. */
  freeTile(tile, taken) {
    if (this.grid.block[tile] === 0 && !taken.has(tile)) return tile;
    const queue = [tile];
    const seen = new Set(queue);
    const { w, h } = this.map;
    while (queue.length > 0) {
      const current = queue.shift();
      const x = current % w;
      const y = Math.floor(current / w);
      for (const [dx, dy] of AROUND) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const next = ny * w + nx;
        if (seen.has(next)) continue;
        seen.add(next);
        if (!canStep(this.grid, current, next, dx !== 0 && dy !== 0)) continue;
        if (!taken.has(next)) return next;
        queue.push(next);
      }
    }
    return tile;
  }
  add(entity) {
    const created = { ...entity, id: this.nextId++ };
    this.entities.push(created);
    this.byId.set(created.id, created);
    return created;
  }
  spawnUnit(defId, kind, faction, tile, level, mods, tags, dialogue) {
    const def = this.map.units[defId];
    const stats = statsFor(def, level, mods);
    return this.add({
      def: defId,
      kind,
      faction,
      x: tileX(tile, this.map.w),
      y: tileY(tile, this.map.w),
      hp: stats.hp,
      maxHp: stats.hp,
      atk: stats.atk,
      armor: stats.def,
      speed: speedPerTick(stats.speed),
      range: stats.range * TILE,
      attackInterval: stats.attackInterval,
      attackCd: 0,
      cooldowns: {},
      buffs: [],
      path: [],
      target: null,
      order: { t: "idle" },
      inventory: [],
      tags: [...tags],
      ai: def.ai,
      home: tile,
      level,
      alive: true,
      count: 1,
      dialogue
    });
  }
  spawnItem(defId, tile, count) {
    return this.add({
      def: defId,
      kind: "item",
      faction: "neutral",
      x: tileX(tile, this.map.w),
      y: tileY(tile, this.map.w),
      hp: 1,
      maxHp: 1,
      atk: 0,
      armor: 0,
      speed: 0,
      range: 0,
      attackInterval: 1,
      attackCd: 0,
      cooldowns: {},
      buffs: [],
      path: [],
      target: null,
      order: { t: "idle" },
      inventory: [],
      tags: [],
      ai: "none",
      home: tile,
      level: 1,
      alive: true,
      count,
      dialogue: null
    });
  }
  refreshBlocked() {
    this.grid.block.set(this.map.block);
    for (const entity of this.entities) {
      if (entity.alive && entity.kind === "structure") {
        this.grid.block[tileOf(entity.x, entity.y, this.map.w)] = 1;
      }
    }
  }
  command(command) {
    const actor = this.byId.get(command.actor);
    if (actor === void 0 || !actor.alive || actor.kind !== "hero") return;
    const { w, h } = this.map;
    if (command.t === "move") {
      if (command.x < 0 || command.y < 0 || command.x >= w || command.y >= h) return;
      const tile = command.y * w + command.x;
      const path = findPath(this.grid, tileOf(actor.x, actor.y, w), tile);
      if (path === null) return;
      actor.path = path;
      actor.target = null;
      actor.order = { t: "move", tile };
      return;
    }
    if (command.t === "attack") {
      const target = this.byId.get(command.target);
      if (target === void 0 || !target.alive || target.kind === "item" || target.faction === actor.faction) return;
      actor.target = target.id;
      actor.order = { t: "attack", target: target.id };
      actor.path = [];
      return;
    }
    if (command.t === "cast") {
      const target = command.target === void 0 ? void 0 : this.byId.get(command.target);
      const skill = this.map.skills[command.skill];
      if (!this.cast(actor, command.skill, target, command.x, command.y)) return;
      if (skill?.target === "unit" && target !== void 0 && target.alive) {
        actor.target = target.id;
        actor.order = { t: "attack", target: target.id };
      }
      return;
    }
    if (command.t === "talk") {
      const target = this.byId.get(command.target);
      if (target === void 0 || !target.alive || target.dialogue === null) return;
      if (distanceSq(actor.x, actor.y, target.x, target.y) > TALK_RANGE * TALK_RANGE) return;
      this.story.openDialogue(target.dialogue);
      return;
    }
    if (command.t === "choose") {
      this.story.choose(command.option);
      return;
    }
    this.use(actor, command.item);
  }
  update(entity) {
    if (!entity.alive || entity.kind === "item") return;
    if (entity.attackCd > 0) entity.attackCd--;
    for (const skill of Object.keys(entity.cooldowns)) {
      if (entity.cooldowns[skill] > 0) entity.cooldowns[skill]--;
    }
    if (entity.buffs.length > 0) entity.buffs = entity.buffs.filter((buff) => buff.until > this.now);
    if (entity.kind === "hero") this.pickup(entity);
    if (entity.faction === "hostile") this.think(entity);
    this.act(entity);
  }
  /** Hostile units notice the nearest hero and give up when it leaves their leash. */
  think(entity) {
    if (entity.ai === "none") return;
    const aggro = entity.ai === "chase" ? CHASE_AGGRO : GUARD_AGGRO;
    const leash = entity.ai === "chase" ? CHASE_LEASH : GUARD_LEASH;
    let target = entity.target === null ? void 0 : this.byId.get(entity.target);
    if (target !== void 0 && (!target.alive || distanceSq(entity.x, entity.y, target.x, target.y) > leash * leash)) {
      target = void 0;
      entity.target = null;
      entity.path = [];
      entity.order = { t: "move", tile: entity.home };
    }
    if (target !== void 0) return;
    const hero = this.nearestHero(entity.x, entity.y, aggro);
    if (hero === void 0) return;
    entity.target = hero.id;
    entity.order = { t: "attack", target: hero.id };
    entity.path = [];
  }
  nearestHero(x, y, within) {
    let best;
    let bestDistance = Number.MAX_SAFE_INTEGER;
    for (const entity of this.entities) {
      if (!entity.alive || entity.kind !== "hero") continue;
      const distance2 = distanceSq(x, y, entity.x, entity.y);
      if (distance2 < bestDistance) {
        best = entity;
        bestDistance = distance2;
      }
    }
    return best !== void 0 && bestDistance <= within * within ? best : void 0;
  }
  act(entity) {
    const order = entity.order;
    if (order.t === "attack") {
      const target = this.byId.get(order.target);
      if (target === void 0 || !target.alive) {
        entity.order = { t: "idle" };
        entity.target = null;
        entity.path = [];
        return;
      }
      const reach = entity.range + TILE / 2;
      if (distanceSq(entity.x, entity.y, target.x, target.y) <= reach * reach) {
        entity.path = [];
        if (entity.attackCd === 0) {
          this.hurt(target, damageOf(entity.atk, target));
          entity.attackCd = entity.attackInterval;
        }
        return;
      }
      this.walkTo(entity, tileOf(target.x, target.y, this.map.w));
      return;
    }
    if (order.t === "move") {
      const here = tileOf(entity.x, entity.y, this.map.w);
      const goal = entity.path.length > 0 ? entity.path[entity.path.length - 1] : -1;
      if (here !== order.tile && goal !== order.tile) {
        const path = findPath(this.grid, here, order.tile);
        if (path === null) {
          entity.order = { t: "idle" };
          entity.path = [];
          return;
        }
        entity.path = path;
      }
      this.follow(entity);
      if (entity.path.length === 0 && tileOf(entity.x, entity.y, this.map.w) === order.tile) {
        entity.order = { t: "idle" };
      }
    }
  }
  walkTo(entity, tile) {
    const goal = entity.path.length > 0 ? entity.path[entity.path.length - 1] : -1;
    if (goal !== tile) {
      const path = findPath(this.grid, tileOf(entity.x, entity.y, this.map.w), tile);
      if (path === null) {
        entity.path = [];
        return;
      }
      entity.path = path;
    }
    this.follow(entity);
  }
  /** Step towards the centre of the next tile on the path, in whole subunits. */
  follow(entity) {
    const { w } = this.map;
    while (entity.path.length > 0) {
      const next2 = entity.path[0];
      if (entity.x !== tileX(next2, w) || entity.y !== tileY(next2, w)) break;
      entity.path.shift();
    }
    const next = entity.path[0];
    if (next === void 0) return;
    if (entity.speed === 0) {
      entity.path = [];
      return;
    }
    const step2 = entity.buffs.some((buff) => buff.kind === "slow") ? Math.max(1, entity.speed >> 1) : entity.speed;
    const cx = tileX(next, w);
    const cy = tileY(next, w);
    const dx = cx - entity.x;
    const dy = cy - entity.y;
    const length = dx !== 0 && dy !== 0 ? Math.max(1, Math.floor(step2 * 181 / 256)) : step2;
    entity.x = Math.abs(dx) <= length ? cx : entity.x + Math.sign(dx) * length;
    entity.y = Math.abs(dy) <= length ? cy : entity.y + Math.sign(dy) * length;
  }
  hurt(target, amount) {
    if (!target.alive) return;
    target.hp -= amount;
    this.events.push({ t: "hit", target: target.id, amount });
    if (target.hp > 0) return;
    target.hp = 0;
    target.alive = false;
    target.path = [];
    this.events.push({ t: "death", id: target.id, def: target.def });
    for (const tag of target.tags) {
      if (this.story.dead(tag)) this.story.signal({ kind: "kill", tag });
    }
    if (target.kind === "structure") this.refreshBlocked();
  }
  cast(actor, skillId, target, pointX, pointY) {
    const skill = this.map.skills[skillId];
    const unit = this.map.units[actor.def];
    if (skill === void 0 || unit === void 0 || !unit.skills.includes(skillId)) return false;
    if ((actor.cooldowns[skillId] ?? 0) > 0) return false;
    const reach = skill.range * TILE + TILE / 2;
    let scope = "self";
    let cx = actor.x;
    let cy = actor.y;
    if (skill.target === "unit") {
      if (target === void 0 || !target.alive) return false;
      if (distanceSq(actor.x, actor.y, target.x, target.y) > reach * reach) return false;
      scope = "unit";
      cx = target.x;
      cy = target.y;
    } else if (skill.target === "aoe") {
      if (pointX !== void 0 && pointY !== void 0) {
        cx = pointX * TILE + TILE / 2;
        cy = pointY * TILE + TILE / 2;
        if (distanceSq(actor.x, actor.y, cx, cy) > reach * reach) return false;
      }
      scope = "area";
    }
    const radius = (skill.radius ?? 0) * TILE;
    for (const effect of skill.effects) this.apply(effect, actor, scope, cx, cy, radius, target);
    actor.cooldowns[skillId] = skill.cooldown;
    this.events.push({ t: "cast", actor: actor.id, skill: skillId });
    return true;
  }
  apply(effect, actor, scope, cx, cy, radius, single) {
    const friendly = effect.kind !== "damage";
    for (const entity of this.entities) {
      if (!entity.alive || entity.kind === "item") continue;
      if (scope === "self" && entity.id !== actor.id) continue;
      if (scope === "unit" && entity.id !== single?.id) continue;
      if (friendly ? entity.faction !== actor.faction : entity.faction === actor.faction) continue;
      if (scope === "area" && distanceSq(entity.x, entity.y, cx, cy) > radius * radius) continue;
      if (effect.kind === "damage") {
        const scaled = effect.amount + Math.floor(actor.atk * (effect.scalePpm ?? 0) / PPM);
        this.hurt(entity, damageOf(scaled, entity));
        continue;
      }
      if (effect.kind === "heal") {
        const before = entity.hp;
        entity.hp = Math.min(entity.maxHp, entity.hp + effect.amount);
        if (entity.hp > before) this.events.push({ t: "heal", target: entity.id, amount: entity.hp - before });
        continue;
      }
      entity.buffs = entity.buffs.filter((buff) => buff.kind !== effect.buff);
      entity.buffs.push({ kind: effect.buff, until: this.now + effect.ticks });
    }
  }
  use(actor, itemId) {
    const item = this.map.items[itemId];
    const slot = actor.inventory.find((entry) => entry.def === itemId);
    if (item === void 0 || slot === void 0 || item.type !== "consumable") return false;
    for (const effect of item.effects ?? []) this.apply(effect, actor, "self", actor.x, actor.y, 0, void 0);
    slot.count -= 1;
    if (slot.count <= 0) actor.inventory = actor.inventory.filter((entry) => entry.count > 0);
    return true;
  }
  pickup(hero) {
    for (const item of this.entities) {
      if (!item.alive || item.kind !== "item") continue;
      if (distanceSq(hero.x, hero.y, item.x, item.y) > PICKUP_RANGE * PICKUP_RANGE) continue;
      item.alive = false;
      const slot = hero.inventory.find((entry) => entry.def === item.def);
      if (slot === void 0) hero.inventory.push({ def: item.def, count: item.count });
      else slot.count += item.count;
      this.equip(hero, item.def);
      this.events.push({ t: "pickup", actor: hero.id, item: item.def, count: item.count });
      this.story.signal({ kind: "pickup", item: item.def });
    }
  }
  equip(hero, itemId) {
    const item = this.map.items[itemId];
    if (item?.type !== "equipment" || item.equip === void 0) return;
    const { hp = 0, atk = 0, def = 0, speed = 0, range = 0, attackInterval = 0 } = item.equip;
    hero.maxHp += hp;
    hero.hp += hp;
    hero.atk += atk;
    hero.armor += def;
    hero.speed += speedPerTick(speed);
    hero.range += range * TILE;
    hero.attackInterval = Math.max(1, hero.attackInterval + attackInterval);
  }
  checkRules() {
    if (this.satisfies(this.map.rules.lose)) {
      this.finish("lost");
      return;
    }
    if (this.satisfies(this.map.rules.win)) this.finish("won");
  }
  finish(status) {
    this.state = status;
    this.events.push({ t: "status", status });
  }
  satisfies(rule) {
    switch (rule.kind) {
      case "kill": {
        let seen = false;
        for (const entity of this.entities) {
          if (!entity.tags.includes(rule.tag)) continue;
          seen = true;
          if (entity.alive) return false;
        }
        return seen;
      }
      case "reach": {
        const [x0, y0, x1, y1] = this.map.placements.regions[rule.region];
        for (const entity of this.entities) {
          if (!entity.alive || entity.kind !== "hero") continue;
          const x = Math.floor(entity.x / TILE);
          const y = Math.floor(entity.y / TILE);
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
        }
        return false;
      }
      case "party-wiped":
        return !this.entities.some((entity) => entity.kind === "hero" && entity.alive);
      case "all-of":
        return rule.of.every((child) => this.satisfies(child));
      case "any-of":
        return rule.of.some((child) => this.satisfies(child));
      default:
        return false;
    }
  }
};

// packages/sim/src/hash.ts
function entityKey(view) {
  return [
    view.id,
    view.def,
    view.kind,
    view.faction,
    view.x,
    view.y,
    view.hp,
    view.maxHp,
    view.alive ? 1 : 0,
    view.level,
    view.buffs.join("+"),
    view.cooldowns === void 0 ? "" : JSON.stringify(view.cooldowns),
    view.inventory === void 0 ? "" : JSON.stringify(view.inventory),
    view.count ?? "",
    view.dialogue ?? ""
  ].join(",");
}
function snapshotHash(snapshot) {
  let hash = 2166136261;
  const mix = (text2) => {
    for (let index = 0; index < text2.length; index++) {
      hash = Math.imul(hash ^ text2.charCodeAt(index), 16777619);
    }
  };
  mix(`${snapshot.tick};${snapshot.status};`);
  const ordered = [...snapshot.entities].sort((a, b) => a.id - b.id);
  for (const view of ordered) mix(`${entityKey(view)};`);
  return hash >>> 0;
}

// packages/sim/src/bot.ts
var DEFAULT_MAX_TICKS = TICKS_PER_SECOND * 60 * 30;
var DEFAULT_PATIENCE = TICKS_PER_SECOND * 30;
var DECIDE_EVERY = 4;
var DEFEND_RANGE = 5 * TILE;
var LOOT_RANGE = 12 * TILE;
var LOOT_PATH = 24;
var NEIGHBOURS3 = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1]
];
function tileOf2(entity, w) {
  return Math.floor(entity.y / TILE) * w + Math.floor(entity.x / TILE);
}
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
var Bot = class {
  sim;
  map;
  maxTicks;
  patience;
  lastProgress = 0;
  heroTiles = /* @__PURE__ */ new Map();
  health = /* @__PURE__ */ new Map();
  seen = /* @__PURE__ */ new Set();
  quests = /* @__PURE__ */ new Map();
  kills = [];
  log = [];
  blocked = null;
  note = "";
  dialogueKey = "";
  constructor(sim, options) {
    this.sim = sim;
    this.map = sim.map;
    this.maxTicks = options.maxTicks ?? DEFAULT_MAX_TICKS;
    this.patience = options.patience ?? DEFAULT_PATIENCE;
  }
  run() {
    try {
      while (this.sim.status === "playing" && this.sim.tick < this.maxTicks) {
        const commands = this.decide();
        for (let step2 = 0; step2 < DECIDE_EVERY; step2++) {
          this.sim.step(step2 === 0 ? commands : []);
          if (this.sim.status !== "playing" || this.sim.tick >= this.maxTicks) break;
        }
        if (this.sim.status === "playing" && this.sim.tick - this.lastProgress > this.patience) break;
      }
    } catch (error) {
      this.note = error instanceof Error ? error.message : String(error);
      return this.report("timeout");
    }
    return this.report(this.sim.status === "playing" ? "timeout" : this.sim.status);
  }
  report(status) {
    const entities = this.sim.list();
    const hero = entities.find((entity) => entity.kind === "hero");
    const stuck = status === "won" ? null : this.stuckAt(status, hero);
    return {
      mapId: this.map.id,
      status,
      winnable: status === "won",
      ticks: this.sim.tick,
      seconds: Math.round(this.sim.tick / TICKS_PER_SECOND),
      hero: hero === void 0 ? null : {
        hp: hero.hp,
        maxHp: hero.maxHp,
        level: hero.level,
        items: hero.inventory.map((entry) => ({ ...entry }))
      },
      quests: this.sim.storyView().quests.map((quest) => ({
        id: quest.id,
        state: quest.state,
        objectives: [...quest.objectives]
      })),
      kills: [...this.kills],
      stuck,
      log: [...this.log]
    };
  }
  stuckAt(status, hero) {
    const x = hero === void 0 ? 0 : Math.floor(hero.x / TILE);
    const y = hero === void 0 ? 0 : Math.floor(hero.y / TILE);
    if (this.note !== "") return { reason: this.note, x, y };
    if (status === "lost") return { reason: "the party was wiped", x, y };
    const goal = this.blocked;
    if (goal === null) {
      return {
        reason: status === "timeout" && this.sim.tick >= this.maxTicks ? "ran out of time" : "made no progress",
        x,
        y
      };
    }
    return {
      reason: goal.note ?? `could not get to ${goal.label}`,
      ...goal.quest === void 0 ? {} : { quest: goal.quest },
      ...goal.objective === void 0 ? {} : { objective: goal.objective },
      x,
      y
    };
  }
  decide() {
    const entities = this.sim.list();
    const story = this.sim.storyView();
    this.blocked = null;
    this.observe(entities, story.quests, story.dialogue);
    const heroes = entities.filter((entity) => entity.alive && entity.kind === "hero");
    if (heroes.length === 0) return [];
    if (story.dialogue !== null) return [this.answer(heroes[0], story.dialogue.id, story.dialogue.node)];
    const grid = this.grid(entities);
    const goals = this.goals(entities, story.quests, heroes[0], grid);
    const commands = [];
    for (const hero of heroes) commands.push(...this.act(hero, goals, entities, grid));
    return commands;
  }
  /** Notice every change that counts as progress, so a run that goes nowhere is caught. */
  observe(entities, quests, dialogue) {
    let progress = false;
    const line = dialogue === null ? "" : `${dialogue.id}:${dialogue.node}`;
    if (line !== this.dialogueKey) {
      this.dialogueKey = line;
      progress = true;
    }
    for (const entity of entities) {
      if (entity.kind === "hero") {
        const tile = tileOf2(entity, this.map.w);
        if (this.heroTiles.get(entity.id) !== tile) progress = true;
        this.heroTiles.set(entity.id, tile);
      } else if (entity.kind !== "item") {
        const before = this.health.get(entity.id);
        if (before !== void 0 && before !== entity.hp) progress = true;
        this.health.set(entity.id, entity.hp);
      }
      if (entity.alive || this.seen.has(entity.id)) continue;
      this.seen.add(entity.id);
      progress = true;
      if (entity.kind === "unit" || entity.kind === "structure") {
        this.kills.push(entity.def);
        this.log.push(`t${this.sim.tick}: ${entity.def} died`);
      }
    }
    for (const quest of quests) {
      const before = this.quests.get(quest.id);
      const objectives = [...quest.objectives];
      if (before !== void 0 && (before.state !== quest.state || before.objectives.join() !== objectives.join())) {
        progress = true;
        this.log.push(`t${this.sim.tick}: ${quest.id} is ${quest.state}`);
      }
      this.quests.set(quest.id, { state: quest.state, objectives });
    }
    if (progress) this.lastProgress = this.sim.tick;
  }
  grid(entities) {
    const { w, h } = this.map;
    const block = new Uint8Array(this.map.block);
    for (const entity of entities) {
      if (entity.alive && entity.kind === "structure") block[tileOf2(entity, w)] = 1;
    }
    return { w, h, block, height: this.map.height };
  }
  /** A route to `tile`, or to the tile next to it when something stands on it. */
  route(from, tile, grid) {
    const direct = findPath(grid, from, tile);
    if (direct !== null) return { tile, path: direct };
    let best = null;
    const x = tile % grid.w;
    const y = (tile - x) / grid.w;
    for (const [dx, dy] of NEIGHBOURS3) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
      const next = ny * grid.w + nx;
      const path = findPath(grid, from, next);
      if (path !== null && (best === null || path.length < best.path.length)) best = { tile: next, path };
    }
    return best;
  }
  goals(entities, quests, hero, grid) {
    const goals = [];
    const threat = this.nearestHostile(entities, hero, grid, DEFEND_RANGE);
    if (threat !== void 0) goals.push({ kind: "kill", label: `the ${threat.def} that is attacking`, target: threat });
    const hunting = this.nearestHostile(entities, hero, grid, LOOT_RANGE) !== void 0;
    const loot = this.loot(entities, hero, grid, hunting);
    if (loot !== null && hero.hp * 4 < hero.maxHp * 3) goals.push(loot);
    for (const quest of quests) {
      if (quest.state !== "active") continue;
      const def = this.map.quests[quest.id];
      if (def === void 0) continue;
      def.objectives.forEach((objective, index) => {
        if (quest.objectives[index] === true) return;
        const goal = this.fromObjective(quest.id, index, objective, entities);
        if (goal !== null) goals.push(goal);
      });
    }
    goals.push(...this.fromRule(this.map.rules.win, entities));
    if (loot !== null && !goals.includes(loot)) goals.push(loot);
    return goals;
  }
  fromObjective(quest, index, objective, entities) {
    switch (objective.kind) {
      case "kill":
        return this.killGoal(objective.tag, `the units tagged "${objective.tag}"`, quest, index, entities);
      case "reach": {
        const tile = this.tileIn(objective.region, entities);
        return tile === null ? { kind: "blocked", label: objective.region, quest, objective: index, note: `the region "${objective.region}" has no tile a hero can stand on` } : { kind: "reach", label: `the region "${objective.region}"`, tile, quest, objective: index };
      }
      case "pickup": {
        const item = entities.find((entity) => entity.alive && entity.kind === "item" && entity.def === objective.item);
        if (item !== void 0) return { kind: "pickup", label: `a ${objective.item}`, target: item, quest, objective: index };
        const carried = entities.some((entity) => entity.alive && entity.kind === "hero" && entity.inventory.some((entry) => entry.def === objective.item));
        return carried ? null : {
          kind: "blocked",
          label: objective.item,
          quest,
          objective: index,
          note: `no ${objective.item} lies on the map and nobody carries one`
        };
      }
      case "talk": {
        const speaker = entities.find((entity) => entity.alive && entity.dialogue === objective.dialogue);
        return speaker === void 0 ? {
          kind: "blocked",
          label: objective.dialogue,
          quest,
          objective: index,
          note: `nobody on the map can start the dialogue "${objective.dialogue}"`
        } : { kind: "talk", label: `whoever starts "${objective.dialogue}"`, target: speaker, quest, objective: index };
      }
    }
  }
  fromRule(rule, entities) {
    switch (rule.kind) {
      case "kill": {
        const goal = this.killGoal(rule.tag, `the units tagged "${rule.tag}"`, void 0, void 0, entities);
        return goal === null ? [] : [goal];
      }
      case "reach": {
        const tile = this.tileIn(rule.region, entities);
        return tile === null ? [] : [{ kind: "reach", label: `the region "${rule.region}"`, tile }];
      }
      case "party-wiped":
        return [];
      case "all-of":
        return rule.of.flatMap((child) => this.fromRule(child, entities));
      case "any-of": {
        for (const child of rule.of) {
          const goals = this.fromRule(child, entities);
          if (goals.length > 0) return goals;
        }
        return [];
      }
    }
  }
  killGoal(tag, label, quest, objective, entities) {
    const carriers = entities.filter((entity) => entity.tags.includes(tag));
    const alive = carriers.find((entity) => entity.alive && entity.kind !== "item" && entity.faction !== "party");
    if (alive !== void 0) return { kind: "kill", label, target: alive, quest, objective };
    if (carriers.length > 0) return null;
    const waiting = this.map.placements.units.some((unit) => unit.dormant && unit.tags.includes(tag));
    return {
      kind: "blocked",
      label,
      quest,
      objective,
      note: waiting ? `nothing carrying "${tag}" is on the map yet: a trigger has to spawn it` : `nothing on the map carries the tag "${tag}"`
    };
  }
  /** The walkable tile of a region that is nearest to the hero. */
  tileIn(region, entities) {
    const rect = this.map.placements.regions[region];
    if (rect === void 0) return null;
    const hero = entities.find((entity) => entity.alive && entity.kind === "hero");
    const hx = hero === void 0 ? 0 : Math.floor(hero.x / TILE);
    const hy = hero === void 0 ? 0 : Math.floor(hero.y / TILE);
    const [x0, y0, x1, y1] = rect;
    let best = null;
    let bestDistance = Number.MAX_SAFE_INTEGER;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= this.map.w || y >= this.map.h) continue;
        const tile = y * this.map.w + x;
        if (this.map.block[tile] !== 0) continue;
        const reach = Math.abs(x - hx) + Math.abs(y - hy);
        if (reach < bestDistance) {
          bestDistance = reach;
          best = tile;
        }
      }
    }
    return best;
  }
  nearestHostile(entities, hero, grid, range) {
    let best;
    let bestDistance = range;
    for (const entity of entities) {
      if (!entity.alive || entity.faction !== "hostile" || entity.kind === "item") continue;
      const gap = distance(hero, entity);
      if (gap > bestDistance) continue;
      if (this.route(tileOf2(hero, this.map.w), tileOf2(entity, this.map.w), grid) === null) continue;
      best = entity;
      bestDistance = gap;
    }
    return best;
  }
  /** Something useful lying close by; a hurt hero goes for a tonic even with enemies about. */
  loot(entities, hero, grid, hunting) {
    const hurt = hero.hp * 4 < hero.maxHp * 3;
    if (hunting && !hurt) return null;
    const from = tileOf2(hero, this.map.w);
    let best = null;
    let bestLength = LOOT_PATH;
    for (const entity of entities) {
      if (!entity.alive || entity.kind !== "item") continue;
      const def = this.map.items[entity.def];
      if (def === void 0 || def.type === "quest") continue;
      if (hunting && def.type !== "consumable") continue;
      const route = this.route(from, tileOf2(entity, this.map.w), grid);
      if (route === null || route.path.length >= bestLength) continue;
      bestLength = route.path.length;
      best = { kind: "loot", label: `a ${entity.def} lying nearby`, target: entity };
    }
    return best;
  }
  act(hero, goals, entities, grid) {
    const commands = [];
    const from = tileOf2(hero, this.map.w);
    let chosen = null;
    let route = null;
    for (const goal of goals) {
      if (goal.kind === "blocked") {
        this.blocked ??= goal;
        continue;
      }
      const target = goal.target === void 0 ? goal.tile : tileOf2(goal.target, this.map.w);
      const found = this.route(from, target, grid);
      if (found === null) {
        this.blocked ??= goal;
        continue;
      }
      chosen = goal;
      route = found;
      break;
    }
    if (chosen === null || route === null) return commands;
    const skill = this.skill(hero, chosen, entities);
    if (skill !== null) commands.push(skill);
    if (hero.hp * 2 < hero.maxHp) {
      const item = hero.inventory.find((entry) => this.map.items[entry.def]?.type === "consumable");
      if (item !== void 0) commands.push({ t: "use", actor: hero.id, item: item.def });
    }
    const x = route.tile % this.map.w;
    const y = (route.tile - x) / this.map.w;
    if (chosen.kind === "kill" && chosen.target !== void 0) {
      const target = chosen.target;
      const inReach = distance(hero, target) <= hero.range + TILE / 2;
      if (inReach) commands.push({ t: "attack", actor: hero.id, target: target.id });
      else if (grid.block[tileOf2(target, this.map.w)] === 1) commands.push({ t: "move", actor: hero.id, x, y });
      else commands.push({ t: "attack", actor: hero.id, target: target.id });
      return commands;
    }
    if (chosen.kind === "talk" && chosen.target !== void 0) {
      if (distance(hero, chosen.target) <= TALK_RANGE) commands.push({ t: "talk", actor: hero.id, target: chosen.target.id });
      else commands.push({ t: "move", actor: hero.id, x, y });
      return commands;
    }
    if (from !== route.tile) commands.push({ t: "move", actor: hero.id, x, y });
    return commands;
  }
  /** Pick whatever the map's own skill table says fits the moment. */
  skill(hero, goal, entities) {
    const unit = this.map.units[hero.def];
    if (unit === void 0) return null;
    const target = goal.kind === "kill" ? goal.target : void 0;
    for (const id of unit.skills) {
      const skill = this.map.skills[id];
      if (skill === void 0 || (hero.cooldowns[id] ?? 0) > 0) continue;
      const heals = skill.effects.some((effect) => effect.kind === "heal");
      const hurts = skill.effects.some((effect) => effect.kind === "damage");
      if (skill.target === "self") {
        if (heals && hero.hp * 5 < hero.maxHp * 3) return { t: "cast", actor: hero.id, skill: id };
        continue;
      }
      if (!hurts || target === void 0) continue;
      const reach = skill.range * TILE + TILE / 2;
      if (distance(hero, target) > reach) continue;
      if (skill.target === "unit") return { t: "cast", actor: hero.id, skill: id, target: target.id };
      const radius = (skill.radius ?? 0) * TILE;
      const caught = entities.filter((entity) => entity.alive && entity.faction === "hostile" && entity.kind !== "item" && Math.hypot(entity.x - target.x, entity.y - target.y) <= radius);
      if (caught.length < 2) continue;
      return {
        t: "cast",
        actor: hero.id,
        skill: id,
        x: Math.floor(target.x / TILE),
        y: Math.floor(target.y / TILE)
      };
    }
    return null;
  }
  /** Answer the open dialogue, preferring the option that gets something done. */
  answer(hero, id, node) {
    const options = this.map.dialogues[id]?.nodes[node]?.options ?? [];
    if (options.length === 0) return { t: "choose", actor: hero.id };
    let pick = 0;
    for (const [index, option] of options.entries()) {
      if ((option.actions ?? []).length > 0) {
        pick = index;
        break;
      }
    }
    return { t: "choose", actor: hero.id, option: pick };
  }
};
function playtest(map, options = {}) {
  return new Bot(new Simulation(map), options).run();
}

// packages/server/src/page-channel.ts
var PAGE_PATH = "/wdw/ws";
var RELAY_CONNECT_TIMEOUT_MS = 5e3;
function parseRoomUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "ws:" && url.protocol !== "wss:") return null;
  if (url.pathname !== ROOM_PATH || url.username !== "" || url.password !== "") return null;
  return url;
}
function readOps(ops) {
  if (!Array.isArray(ops)) return null;
  const read = [];
  for (const op of ops) {
    if (typeof op !== "object" || op === null) return null;
    const raw = op;
    if (typeof raw.path !== "string") return null;
    if (raw.op === "set" && "value" in raw) read.push({ op: "set", path: raw.path, value: raw.value });
    else if (raw.op === "remove") read.push({ op: "remove", path: raw.path });
    else return null;
  }
  return read;
}
function readBrief(brief) {
  if (typeof brief !== "object" || brief === null) return null;
  const raw = brief;
  if (typeof raw.id !== "string" || raw.id === "") return null;
  if (typeof raw.name !== "object" || raw.name === null) return null;
  if (typeof raw.name.zh !== "string" && typeof raw.name.en !== "string") return null;
  return brief;
}
function reasonOf(cause) {
  return cause instanceof Error ? cause.message : String(cause);
}
var PageChannel = class {
  constructor(room, maps, editor) {
    this.room = room;
    this.maps = maps;
    this.editor = editor;
    this.sockets.on("connection", (page) => this.accept(page));
  }
  room;
  maps;
  editor;
  sockets = new import_websocket_server.default({ noServer: true, maxPayload: 1024 * 1024 });
  relays = /* @__PURE__ */ new Map();
  watchers = /* @__PURE__ */ new Map();
  /** Take over an upgrade the DSH web server has already admitted. */
  upgrade(request, socket, head) {
    this.sockets.handleUpgrade(request, socket, head, (page) => this.sockets.emit("connection", page, request));
  }
  /** Push the current LAN room state to every open page. */
  publish() {
    const frame = encode({ t: "lan", state: this.room.state() });
    for (const page of this.sockets.clients) {
      if (page.readyState === page.OPEN) page.send(frame);
    }
  }
  accept(page) {
    const send = (message2) => {
      if (page.readyState === page.OPEN) page.send(encode(message2));
    };
    send({ t: "hello", v: PROTOCOL_VERSION });
    send({ t: "lan", state: this.room.state() });
    page.on("message", (data, isBinary) => {
      const message2 = isBinary ? null : decode(data.toString());
      if (message2 === null) return;
      switch (message2.t) {
        case "ping":
          return send({ t: "pong", id: message2.id });
        case "map":
          return void this.answerMap(message2.id, message2.map, send);
        case "maps":
          return void this.answerMaps(message2.id, send);
        case "edit":
          return void this.answerEdit(message2, send);
        case "check":
          return void this.answerCheck(message2, send);
        case "create":
          return void this.answerCreate(message2, send);
        case "playtest":
          return void this.answerPlaytest(message2, send);
        case "watch":
          return this.watch(page, message2.map, send);
        case "unwatch":
          return this.unwatch(page);
        case "lan-start":
          return void this.room.start();
        case "lan-stop":
          return void this.room.stop();
        case "relay-open":
          return this.openRelay(page, message2.url, send);
        case "relay-send": {
          const relay = this.relays.get(page);
          if (relay?.readyState === relay?.OPEN && typeof message2.data === "string") relay?.send(message2.data);
          return;
        }
        case "relay-close":
          return this.closeRelay(page);
      }
    });
    page.on("error", () => {
    });
    page.on("close", () => {
      this.closeRelay(page);
      this.unwatch(page);
    });
  }
  async answerMap(id, name2, send) {
    if (typeof name2 !== "string") return send({ t: "map", id, error: "invalid map name" });
    try {
      const files = await this.maps?.read(name2) ?? null;
      send(files === null ? { t: "map", id, error: `no such map "${name2}"` } : { t: "map", id, files });
    } catch (cause) {
      send({ t: "map", id, error: reasonOf(cause) });
    }
  }
  async answerMaps(id, send) {
    try {
      send({ t: "maps", id, maps: await this.maps?.list() ?? [] });
    } catch (cause) {
      send({ t: "maps", id, error: reasonOf(cause) });
    }
  }
  /** Apply edits and answer with what was written and what the validator says about it. */
  async answerEdit(message2, send) {
    const ops = readOps(message2.ops);
    if (this.editor === void 0 || ops === null || typeof message2.map !== "string") {
      return send({ t: "saved", id: message2.id, error: "this Host cannot edit maps" });
    }
    try {
      const files = await this.editor.patch(message2.map, ops);
      send({ t: "saved", id: message2.id, files, problems: await this.editor.check(message2.map) });
    } catch (cause) {
      send({ t: "saved", id: message2.id, error: reasonOf(cause) });
    }
  }
  async answerCheck(message2, send) {
    if (this.editor === void 0 || typeof message2.map !== "string") {
      return send({ t: "checked", id: message2.id, error: "this Host cannot check maps" });
    }
    try {
      send({ t: "checked", id: message2.id, problems: await this.editor.check(message2.map) });
    } catch (cause) {
      send({ t: "checked", id: message2.id, error: reasonOf(cause) });
    }
  }
  async answerCreate(message2, send) {
    const brief = readBrief(message2.brief);
    if (this.editor === void 0 || brief === null) {
      return send({ t: "saved", id: message2.id, error: "this Host cannot build a map from that" });
    }
    try {
      const files = await this.editor.create(brief);
      send({ t: "saved", id: message2.id, files, problems: await this.editor.check(brief.id) });
    } catch (cause) {
      send({ t: "saved", id: message2.id, error: reasonOf(cause) });
    }
  }
  async answerPlaytest(message2, send) {
    if (this.editor === void 0 || typeof message2.map !== "string") {
      return send({ t: "playtested", id: message2.id, error: "this Host cannot playtest maps" });
    }
    const options = {};
    if (typeof message2.maxMinutes === "number" && message2.maxMinutes > 0) {
      options.maxTicks = Math.round(message2.maxMinutes * 60 * TICKS_PER_SECOND);
    }
    if (typeof message2.patienceSeconds === "number" && message2.patienceSeconds > 0) {
      options.patience = Math.round(message2.patienceSeconds * TICKS_PER_SECOND);
    }
    try {
      send({ t: "playtested", id: message2.id, report: await this.editor.playtest(message2.map, options) });
    } catch (cause) {
      send({ t: "playtested", id: message2.id, error: reasonOf(cause) });
    }
  }
  /** One map per page is watched; a second watch replaces the first. */
  watch(page, map, send) {
    this.unwatch(page);
    if (this.editor === void 0 || typeof map !== "string") return;
    this.watchers.set(page, this.editor.watch(map, () => send({ t: "changed", map })));
  }
  unwatch(page) {
    const stop = this.watchers.get(page);
    if (stop === void 0) return;
    this.watchers.delete(page);
    stop();
  }
  openRelay(page, raw, send) {
    this.closeRelay(page);
    const url = typeof raw === "string" ? parseRoomUrl(raw) : null;
    if (url === null) return send({ t: "relay-closed", reason: "invalid room address" });
    const relay = new import_websocket.default(url, { handshakeTimeout: RELAY_CONNECT_TIMEOUT_MS, maxPayload: 8 * 1024 * 1024 });
    this.relays.set(page, relay);
    const current = () => this.relays.get(page) === relay;
    relay.on("open", () => {
      if (current()) send({ t: "relay-open" });
    });
    relay.on("message", (data, isBinary) => {
      if (current() && !isBinary) send({ t: "relay-msg", data: data.toString() });
    });
    relay.on("unexpected-response", (_request, response) => {
      if (!current()) return;
      this.relays.delete(page);
      send({ t: "relay-closed", reason: response.statusCode === 403 ? "wrong room code" : response.statusCode === 503 ? "room is full" : `refused (${response.statusCode})` });
      relay.terminate();
    });
    relay.on("error", (cause) => {
      if (!current()) return;
      this.relays.delete(page);
      send({ t: "relay-closed", reason: cause.code ?? cause.message });
    });
    relay.on("close", () => {
      if (!current()) return;
      this.relays.delete(page);
      send({ t: "relay-closed", reason: "closed" });
    });
  }
  closeRelay(page) {
    const relay = this.relays.get(page);
    if (relay === void 0) return;
    this.relays.delete(page);
    relay.terminate();
  }
  /** Drop every page socket and relay. */
  async close() {
    for (const stop of this.watchers.values()) stop();
    this.watchers.clear();
    for (const relay of this.relays.values()) relay.terminate();
    this.relays.clear();
    for (const page of this.sockets.clients) page.terminate();
    await new Promise((resolve) => this.sockets.close(() => resolve()));
  }
};

// packages/server/src/session.ts
import { randomBytes, timingSafeEqual as timingSafeEqual2 } from "node:crypto";
var MAX_TEXT = 200;
var MAX_NAME = 24;
var MAX_QUEUE = 64;
var FULL_EVERY = TICKS_PER_SECOND * 5;
var DEFAULT_GRACE_MS = 6e4;
function sameSecret(given, expected) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual2(a, b);
}
function cleanName(raw, fallback) {
  if (typeof raw !== "string") return fallback;
  const text2 = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_NAME);
  return text2 === "" ? fallback : text2;
}
var RoomSession = class {
  constructor(options) {
    this.options = options;
  }
  options;
  seats = /* @__PURE__ */ new Map();
  connections = /* @__PURE__ */ new Map();
  maps = [];
  mapId = null;
  files = null;
  sim = null;
  timer;
  nextSeat = 1;
  starting = false;
  /** Peers holding a socket right now. */
  connected() {
    return this.connections.size;
  }
  /** A socket was admitted; nothing is known about who is on it until it says hello. */
  connect(peer) {
    this.connections.set(peer, { peer, seat: null });
    this.options.onChange();
    void this.refreshMaps();
  }
  message(peer, message2) {
    const connection = this.connections.get(peer);
    if (connection === void 0) return;
    if (connection.seat === null) {
      if (message2.t !== "hello") {
        peer.send({ t: "error", code: "hello-first", message: "say hello before anything else" });
        peer.close();
        return;
      }
      this.hello(connection, message2);
      return;
    }
    const seat = connection.seat;
    switch (message2.t) {
      case "hello":
        return;
      case "ping":
        if (Number.isInteger(message2.id)) this.send(seat, { t: "pong", id: message2.id });
        return;
      case "say": {
        if (typeof message2.text !== "string") return;
        const text2 = message2.text.slice(0, MAX_TEXT);
        if (text2.trim() === "") return;
        for (const other of this.seats.values()) this.send(other, { t: "say", from: seat.id, name: seat.name, text: text2 });
        return;
      }
      case "ready":
        seat.ready = message2.ready === true;
        this.publishLobby();
        return;
      case "map":
        if (!seat.host) return this.refuse(seat, "not-host", "only the host picks the map");
        if (typeof message2.map === "string" && this.maps.some((entry) => entry.id === message2.map)) {
          this.mapId = message2.map;
          this.publishLobby();
        }
        return;
      case "start":
        void this.start(seat);
        return;
      case "stop":
        if (!seat.host) return this.refuse(seat, "not-host", "only the host can end a game");
        this.endGame();
        this.publishLobby();
        return;
      case "cmd": {
        if (this.sim === null) return this.refuse(seat, "not-running", "no game is running");
        if (!Number.isInteger(message2.seq) || message2.seq <= seat.ack) return;
        const command = parseCommand(message2.command);
        if (command === null) return this.refuse(seat, "bad-command", "that is not a command");
        if (seat.heroId === null || command.actor !== seat.heroId) {
          return this.refuse(seat, "not-your-hero", "that hero is not yours");
        }
        if (seat.queue.length >= MAX_QUEUE) return this.refuse(seat, "too-many-commands", "too many commands at once");
        seat.ack = message2.seq;
        seat.queue.push(command);
        return;
      }
    }
  }
  /** The socket is gone; the seat stays for a while so its player can take the hero back. */
  disconnect(peer) {
    const connection = this.connections.get(peer);
    if (connection === void 0) return;
    this.connections.delete(peer);
    const seat = connection.seat;
    if (seat === null) {
      this.options.onChange();
      return;
    }
    if (seat.socket === peer) seat.socket = null;
    if (seat.gone === void 0) {
      seat.gone = setTimeout(() => {
        this.drop(seat);
      }, this.options.graceMs ?? DEFAULT_GRACE_MS);
    }
    this.publishLobby();
  }
  /** Forget every seat and stop the game. The listener closes its sockets. */
  close() {
    this.stopLoop();
    for (const seat of this.seats.values()) {
      if (seat.gone !== void 0) clearTimeout(seat.gone);
    }
    this.seats.clear();
    this.connections.clear();
    this.files = null;
    this.sim = null;
  }
  hello(connection, message2) {
    const { peer } = connection;
    if (message2.v !== PROTOCOL_VERSION) {
      peer.send({
        t: "error",
        code: "version",
        message: `this room speaks protocol ${PROTOCOL_VERSION}, the client speaks ${typeof message2.v === "number" ? message2.v : "another version"}`
      });
      peer.close();
      return;
    }
    const token = typeof message2.token === "string" ? message2.token : "";
    const known = token === "" ? void 0 : [...this.seats.values()].find((seat2) => sameSecret(token, seat2.token));
    if (known === void 0) {
      if (this.sim !== null) {
        peer.send({ t: "error", code: "in-progress", message: "a game is already running; rejoin with your own seat to take your hero back" });
        peer.close();
        return;
      }
      if (this.seats.size >= this.options.maxPeers) {
        peer.send({ t: "error", code: "full", message: "the room is full" });
        peer.close();
        return;
      }
    }
    const seat = known ?? this.addSeat();
    if (seat.gone !== void 0) {
      clearTimeout(seat.gone);
      seat.gone = void 0;
    }
    if (seat.socket !== null && seat.socket !== peer) {
      this.connections.delete(seat.socket);
      seat.socket.close();
    }
    if (![...this.seats.values()].some((other) => other.host)) seat.host = true;
    seat.socket = peer;
    seat.name = cleanName(message2.name, seat.name);
    seat.sent = null;
    seat.story = null;
    seat.ack = 0;
    connection.seat = seat;
    this.send(seat, {
      t: "welcome",
      v: PROTOCOL_VERSION,
      peerId: seat.id,
      token: seat.token,
      host: seat.host,
      lobby: this.lobby(),
      serverVersion: this.options.version
    });
    if (this.sim !== null) this.sendStart(seat);
    this.publishLobby();
  }
  addSeat() {
    const id = `p${this.nextSeat++}`;
    const seat = {
      id,
      token: randomBytes(16).toString("hex"),
      name: id,
      ready: false,
      host: this.seats.size === 0,
      socket: null,
      heroId: null,
      ack: 0,
      queue: [],
      sent: null,
      story: null,
      gone: void 0
    };
    this.seats.set(id, seat);
    return seat;
  }
  drop(seat) {
    seat.gone = void 0;
    if (seat.socket !== null) return;
    this.seats.delete(seat.id);
    if (seat.host) {
      const next = [...this.seats.values()].find((other) => other.socket !== null);
      if (next !== void 0) next.host = true;
    }
    this.publishLobby();
  }
  async refreshMaps() {
    try {
      this.maps = await this.options.source.list();
      if (this.mapId === null || !this.maps.some((entry) => entry.id === this.mapId)) this.mapId = this.maps[0]?.id ?? null;
      this.publishLobby();
    } catch {
    }
  }
  async start(seat) {
    if (this.starting) return;
    if (this.sim !== null && this.sim.status === "playing") return this.refuse(seat, "already-running", "a game is already running");
    if (!seat.host) return this.refuse(seat, "not-host", "only the host can start a game");
    const waiting = [...this.seats.values()].find((other) => other !== seat && other.socket !== null && !other.ready);
    if (waiting !== void 0) return this.refuse(seat, "not-ready", `${waiting.name} is not ready yet`);
    const mapId = this.mapId ?? this.maps[0]?.id;
    if (mapId === void 0) return this.refuse(seat, "no-map", "this machine has no map to play");
    this.starting = true;
    this.endGame();
    try {
      const files = await this.options.source.read(mapId);
      if (files === null) throw new Error(`there is no map "${mapId}"`);
      const { map, problems } = checkMap(files);
      if (map === null) throw new Error(`map "${mapId}" does not pass validation: ${problems.join("; ")}`);
      const seats = [...this.seats.values()];
      if (seats.length > map.partyMax) throw new Error(`this map takes at most ${map.partyMax} players`);
      const party = seats.map((_, index) => map.heroes[index % map.heroes.length]);
      this.sim = new Simulation(map, { party });
      this.files = files;
      this.mapId = mapId;
      const heroes = this.sim.list().filter((entity) => entity.kind === "hero");
      seats.forEach((other, index) => {
        other.heroId = heroes[index]?.id ?? null;
        other.ack = 0;
        other.queue = [];
        other.sent = null;
        other.story = null;
      });
      for (const other of seats) this.sendStart(other);
      this.timer = setInterval(() => {
        this.tick();
      }, 1e3 / TICKS_PER_SECOND);
      this.publishLobby();
    } catch (cause) {
      this.sim = null;
      this.files = null;
      this.refuse(seat, "start-failed", cause instanceof Error ? cause.message : String(cause));
    } finally {
      this.starting = false;
    }
  }
  tick() {
    const sim = this.sim;
    if (sim === null) return;
    const commands = [];
    for (const seat of this.seats.values()) {
      if (seat.queue.length === 0) continue;
      commands.push(...seat.queue);
      seat.queue = [];
    }
    try {
      this.options.onTick?.(sim.tick, commands);
      sim.step(commands);
    } catch (cause) {
      this.fail(cause);
      return;
    }
    const snapshot = sim.snapshot();
    const hash = snapshotHash(snapshot);
    for (const seat of this.seats.values()) {
      if (seat.socket !== null) this.sendSnap(seat, snapshot, hash);
    }
    if (snapshot.status !== "playing") this.stopLoop();
  }
  sendSnap(seat, snapshot, hash) {
    const next = /* @__PURE__ */ new Map();
    for (const view of snapshot.entities) next.set(view.id, entityKey(view));
    const previous = seat.sent;
    const full = previous === null || snapshot.tick % FULL_EVERY === 0;
    seat.sent = next;
    const storyKey = JSON.stringify(snapshot.story);
    const story = storyKey === seat.story ? void 0 : snapshot.story;
    seat.story = storyKey;
    this.send(seat, {
      t: "snap",
      tick: snapshot.tick,
      status: snapshot.status,
      ...full ? { full: snapshot.entities } : {
        changed: snapshot.entities.filter((view) => previous.get(view.id) !== next.get(view.id)),
        removed: [...previous.keys()].filter((id) => !next.has(id))
      },
      events: snapshot.events,
      ...story === void 0 ? {} : { story },
      ack: seat.ack,
      hash
    });
  }
  sendStart(seat) {
    if (this.sim === null || this.files === null) return;
    this.send(seat, {
      t: "start",
      map: this.files,
      party: [...this.seats.values()].filter((other) => other.heroId !== null).map((other) => ({ peerId: other.id, heroId: other.heroId })),
      tick: this.sim.tick
    });
  }
  endGame() {
    this.stopLoop();
    this.sim = null;
    this.files = null;
    for (const seat of this.seats.values()) {
      seat.heroId = null;
      seat.queue = [];
      seat.sent = null;
      seat.story = null;
    }
  }
  fail(cause) {
    const message2 = cause instanceof Error ? cause.message : String(cause);
    for (const seat of this.seats.values()) this.refuse(seat, "sim-failed", message2);
    this.endGame();
    this.publishLobby();
  }
  stopLoop() {
    if (this.timer !== void 0) clearInterval(this.timer);
    this.timer = void 0;
  }
  lobby() {
    const peers = [...this.seats.values()].map((seat) => ({
      id: seat.id,
      name: seat.name,
      ready: seat.ready,
      host: seat.host,
      connected: seat.socket !== null,
      heroId: seat.heroId
    }));
    return {
      phase: this.sim === null ? "lobby" : "playing",
      mapId: this.mapId,
      maps: this.maps,
      peers,
      maxPeers: this.options.maxPeers
    };
  }
  publishLobby() {
    const state = this.lobby();
    for (const seat of this.seats.values()) this.send(seat, { t: "lobby", lobby: state });
    this.options.onChange();
  }
  send(seat, message2) {
    seat.socket?.send(message2);
  }
  refuse(seat, code, message2) {
    this.send(seat, { t: "error", code, message: message2 });
  }
};

// src/host/maps.ts
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { readdirSync, watch as watchPath } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
var MAP_FILES = ["map.json", "terrain.json", "entities.json", "defs/units.json", "defs/skills.json", "defs/items.json"];
var STORY_FILES = {
  triggers: "triggers/triggers.json",
  quests: "story/quests.json",
  dialogues: "story/dialogues.json"
};
var WATCH_DEBOUNCE_MS = 120;
function watchMapDir(dir, onChange) {
  try {
    return [watchPath(dir, { recursive: true }, onChange)];
  } catch {
    const watchers = [];
    try {
      watchers.push(watchPath(dir, onChange));
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) watchers.push(watchPath(join(dir, entry.name), onChange));
      }
    } catch {
    }
    return watchers;
  }
}
function userMapsDir() {
  return join(process.env.DSH_HOME ?? join(homedir(), ".dsh"), "wdw", "maps");
}
async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (cause) {
    if (cause.code === "ENOENT") return void 0;
    throw cause;
  }
}
var MapStore = class {
  constructor(bundled, user) {
    this.bundled = bundled;
    this.user = user;
  }
  bundled;
  user;
  watchers = /* @__PURE__ */ new Map();
  listeners = /* @__PURE__ */ new Map();
  pending = /* @__PURE__ */ new Map();
  dir(id, source) {
    return join(source === "bundled" ? this.bundled : this.user, id);
  }
  async has(id, source) {
    return await readJson(join(this.dir(id, source), "map.json")) !== void 0;
  }
  /** The files of one map directory, or null when it is not a map. */
  async files(dir) {
    const [map, terrain2, entities, units, skills, items] = await Promise.all(
      MAP_FILES.map((file) => readJson(join(dir, file)))
    );
    if (map === void 0 || terrain2 === void 0 || entities === void 0 || units === void 0 || skills === void 0 || items === void 0) return null;
    const [triggers, quests, dialogues] = await Promise.all([
      readJson(join(dir, STORY_FILES.triggers)),
      readJson(join(dir, STORY_FILES.quests)),
      readJson(join(dir, STORY_FILES.dialogues))
    ]);
    return {
      map,
      terrain: terrain2,
      entities,
      defs: {
        units,
        skills,
        items
      },
      ...triggers === void 0 ? {} : { triggers },
      ...quests === void 0 ? {} : { quests },
      ...dialogues === void 0 ? {} : { dialogues }
    };
  }
  /** Where a map is read from: this machine's copy first, then the shipped one. */
  async sourceOf(id) {
    if (!MAP_ID.test(id)) return null;
    if (await this.has(id, "user")) return "user";
    if (await this.has(id, "bundled")) return "bundled";
    return null;
  }
  async exists(id) {
    return await this.sourceOf(id) !== null;
  }
  async read(id) {
    const source = await this.sourceOf(id);
    return source === null ? null : this.files(this.dir(id, source));
  }
  async list() {
    const sources = ["user", "bundled"];
    const found = /* @__PURE__ */ new Map();
    for (const source of sources) {
      let entries;
      try {
        entries = await readdir(source === "bundled" ? this.bundled : this.user, { withFileTypes: true });
      } catch (cause) {
        if (cause.code === "ENOENT") continue;
        throw cause;
      }
      for (const entry of entries) {
        if (entry.isDirectory() && MAP_ID.test(entry.name) && !found.has(entry.name)) found.set(entry.name, source);
      }
    }
    const listed = await Promise.all([...found].map(async ([id, source]) => {
      const map = await readJson(join(this.dir(id, source), "map.json"));
      return map === void 0 ? null : { id, name: map.name, source, w: map.size.w, h: map.size.h };
    }));
    return listed.filter((entry) => entry !== null).sort((a, b) => a.id.localeCompare(b.id));
  }
  /** Write a map to this machine's own directory. */
  async write(id, files) {
    if (!MAP_ID.test(id)) throw new Error(`"${id}" is not a usable map id`);
    if (!await this.has(id, "user") && await this.has(id, "bundled")) {
      throw new Error(`map "${id}" ships with the plugin and cannot be changed; create a copy under another id`);
    }
    const dir = this.dir(id, "user");
    const parts = [
      ["map.json", files.map],
      ["terrain.json", files.terrain],
      ["entities.json", files.entities],
      ["defs/units.json", files.defs.units],
      ["defs/skills.json", files.defs.skills],
      ["defs/items.json", files.defs.items]
    ];
    if (files.triggers !== void 0) parts.push([STORY_FILES.triggers, files.triggers]);
    if (files.quests !== void 0) parts.push([STORY_FILES.quests, files.quests]);
    if (files.dialogues !== void 0) parts.push([STORY_FILES.dialogues, files.dialogues]);
    for (const [file, value] of parts) {
      const path = join(dir, file);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, `${JSON.stringify(value, null, 2)}
`, "utf8");
    }
    this.notify(id);
  }
  /** Tell `listener` when the files of a map change, whoever wrote them. */
  watch(id, listener) {
    const listeners = this.listeners.get(id) ?? /* @__PURE__ */ new Set();
    const first = listeners.size === 0;
    listeners.add(listener);
    this.listeners.set(id, listeners);
    if (first) void this.startWatching(id);
    return () => {
      const current = this.listeners.get(id);
      if (current === void 0) return;
      current.delete(listener);
      if (current.size > 0) return;
      this.listeners.delete(id);
      this.stopWatching(id);
    };
  }
  async startWatching(id) {
    const source = await this.sourceOf(id);
    if (source === null || !this.listeners.has(id)) return;
    this.watchers.set(id, watchMapDir(this.dir(id, source), () => this.notify(id)));
  }
  stopWatching(id) {
    for (const watcher of this.watchers.get(id) ?? []) watcher.close();
    this.watchers.delete(id);
    const timer = this.pending.get(id);
    if (timer !== void 0) clearTimeout(timer);
    this.pending.delete(id);
  }
  notify(id) {
    const timer = this.pending.get(id);
    if (timer !== void 0) clearTimeout(timer);
    const next = setTimeout(() => {
      this.pending.delete(id);
      for (const listener of [...this.listeners.get(id) ?? []]) listener();
    }, WATCH_DEBOUNCE_MS);
    next.unref();
    this.pending.set(id, next);
  }
};

// src/host/service.ts
var MapServiceError = class extends Error {
};
function pageEditor(store, service) {
  return {
    patch: (id, ops) => service.patch(id, ops),
    check: async (id) => (await service.check(id)).problems,
    create: (brief) => service.create(brief),
    playtest: (id, options) => service.playtest(id, options),
    watch: (id, listener) => store.watch(id, listener)
  };
}
var MapService = class {
  constructor(store) {
    this.store = store;
  }
  store;
  list() {
    return this.store.list();
  }
  async files(id) {
    const files = await this.store.read(id);
    if (files === null) throw new MapServiceError(`there is no map "${id}"`);
    return files;
  }
  async create(brief) {
    if (await this.store.exists(brief.id)) {
      throw new MapServiceError(`map "${brief.id}" already exists; patch it or pick another id`);
    }
    const files = scaffoldMap(brief);
    await this.store.write(brief.id, files);
    return files;
  }
  /** Apply operations and save. A patch that cannot be applied leaves the map on disk alone. */
  async patch(id, ops) {
    const next = applyPatch(await this.files(id), ops);
    await this.store.write(id, next);
    return next;
  }
  async check(id) {
    return checkMap(await this.files(id));
  }
  async preview(id) {
    return previewOf(await this.files(id));
  }
  async playtest(id, options) {
    const { map, problems } = await this.check(id);
    if (map === null) throw new MapServiceError(`map "${id}" does not pass validation: ${problems.join("; ")}`);
    return playtest(map, options);
  }
};

// src/host/tools.ts
import { defineTool } from "@deepseek-ai/dsh-tools";
var LOCALIZED = {
  type: "object",
  additionalProperties: false,
  properties: {
    zh: { type: "string", description: "Chinese text." },
    en: { type: "string", description: "English text." }
  }
};
var BRIEF = {
  type: "object",
  additionalProperties: false,
  description: 'What the map should be; only "name" is required. The template fills in everything else.',
  properties: {
    name: { ...LOCALIZED, required: true, description: "Map name shown in the map list." },
    theme: { type: "string", enum: ["meadow", "desert", "harbor", "ruins", "snow"], description: "Ground theme of the rooms." },
    areas: { type: "integer", description: "Rooms between the start and the bosses, 2 to 6 (default 3)." },
    bosses: { type: "integer", description: "Bosses waiting in the last room, 1 to 3 (default 1)." },
    difficulty: { type: "string", enum: ["easy", "normal", "hard"], description: "Enemy and supply numbers (default normal)." },
    seed: { type: "integer", description: "The same brief and seed always build the same map." },
    hero: { ...LOCALIZED, description: "Name of the hero the party plays." },
    guide: { ...LOCALIZED, description: "Name of the unit that gives the first quest." },
    boss: { ...LOCALIZED, description: "Name of the boss unit." },
    intro: { ...LOCALIZED, description: "The first line the guide says." },
    goal: { ...LOCALIZED, description: "Name of the last quest." }
  }
};
var OP = {
  type: "object",
  additionalProperties: false,
  properties: {
    op: { type: "string", enum: ["set", "remove"], required: true, description: '"set" writes a value, "remove" deletes the key or item.' },
    path: {
      type: "string",
      required: true,
      description: 'Dotted path that starts with a file name, such as map.name.zh or terrain.legend. Array items are addressed by index. A key that contains a dot goes in double quotes: entities.units."u.a1.guard-1".level, quests.quests."q.area-0".name.'
    },
    value: { type: "json", description: 'The value to write; required for "set".' }
  }
};
function message(cause) {
  return cause instanceof Error ? cause.message : String(cause);
}
function blocks(lines) {
  return [{ type: "text", text: lines.join("\n") }];
}
function requireId(id, action) {
  if (id === void 0 || id === "") throw new MapServiceError(`"${action}" needs a map_id`);
  return id;
}
function opsOf(ops, action) {
  if (ops === void 0 || ops.length === 0) throw new MapServiceError(`"${action}" needs at least one operation in "ops"`);
  return ops.map((op) => {
    if (op.op === "remove") return { op: "remove", path: op.path };
    if (op.value === void 0) throw new MapServiceError(`the "set" of "${op.path}" has no value`);
    return { op: "set", path: op.path, value: op.value };
  });
}
function briefOf(id, brief) {
  if (brief === void 0) throw new MapServiceError('"create" needs a "brief" with at least a name');
  if (brief.name?.zh === void 0 && brief.name?.en === void 0) {
    throw new MapServiceError("the brief needs a name in zh or en");
  }
  const { name: name2, ...rest } = brief;
  return { ...rest, id, name: name2 };
}
function describeFiles(files, problems) {
  const quests = Object.keys(files.quests?.quests ?? {}).length;
  const lines = [
    `${files.map.size.w}x${files.map.size.h}, ${Object.keys(files.entities.units).length} units, ${Object.keys(files.entities.items).length} items, ${Object.keys(files.entities.structures).length} structures, ${quests} quests`
  ];
  if (problems.length === 0) lines.push("valid: yes");
  else {
    lines.push(`valid: no, ${problems.length} problem(s)`);
    for (const problem of problems) lines.push(`- ${problem}`);
  }
  return lines;
}
function card(value, tool) {
  return {
    kind: "wdw-map-card",
    tool,
    action: value.action,
    id: value.id,
    ...value.problems === void 0 ? {} : { problems: value.problems },
    ...value.preview === void 0 ? {} : { preview: value.preview }
  };
}
function mapTool(service) {
  return defineTool({
    name: "wdw_map",
    description: 'Whale Dream Workshop maps. "create" builds a complete, playable map from a short brief (name, theme, rooms, bosses, difficulty); "patch" edits one map with a list of set/remove operations on its JSON; "read" returns the files; "validate" reports every problem the validator finds; "render_preview" returns the thumbnail; "list" shows the maps on this machine. A map that ships with the plugin cannot be changed. Paths are dotted and start with a file name: map, terrain, entities, defs, triggers, quests or dialogues; a key that contains a dot goes in double quotes, as in defs.units."unit.guard".stats.hp.',
    parameters: {
      action: { type: "string", enum: ["list", "create", "read", "patch", "validate", "render_preview"], required: true, description: "What to do." },
      map_id: { type: "string", description: 'Map id: lower-case letters, digits and dashes. Needed by every action but "list"; for "create" it is the id of the new map.' },
      brief: { ...BRIEF, description: 'The map to build; only for "create".' },
      ops: { type: "array", items: OP, description: 'The edits to apply, in order; only for "patch".' }
    },
    output: {
      schema: { type: "json" },
      render: (_args, value) => {
        if (!value.ok) return blocks([`wdw_map ${value.action} failed: ${value.error ?? "unknown error"}`]);
        switch (value.action) {
          case "list":
            return blocks((value.maps ?? []).map((entry) => `${entry.id} (${entry.source}, ${entry.w}x${entry.h}) ${entry.name.zh ?? entry.name.en ?? ""}`));
          case "read":
            return blocks([JSON.stringify(value.files)]);
          case "validate":
            return blocks([
              `map "${value.id}": ${value.valid === true ? "valid" : "not valid"}`,
              ...(value.problems ?? []).map((problem) => `- ${problem}`)
            ]);
          case "render_preview":
            return blocks([`map "${value.id}": preview ready (${value.preview?.w ?? 0}x${value.preview?.h ?? 0})`]);
          default:
            return blocks([
              `map "${value.id}" saved`,
              ...value.files === void 0 ? [] : describeFiles(value.files, value.problems ?? [])
            ]);
        }
      },
      presentationMeta: (_args, value) => card(value, "map")
    },
    isConcurrencySafe: (args) => args.action !== "create" && args.action !== "patch",
    async execute(args) {
      const { action } = args;
      try {
        switch (action) {
          case "list":
            return { ok: true, action, id: null, maps: await service.list() };
          case "create": {
            const id = requireId(args.map_id, action);
            const files = await service.create(briefOf(id, args.brief));
            const { problems } = await service.check(id);
            return { ok: true, action, id, valid: problems.length === 0, files, problems, preview: await service.preview(id) };
          }
          case "read": {
            const id = requireId(args.map_id, action);
            return { ok: true, action, id, files: await service.files(id) };
          }
          case "patch": {
            const id = requireId(args.map_id, action);
            const files = await service.patch(id, opsOf(args.ops, action));
            const { problems } = await service.check(id);
            return { ok: true, action, id, valid: problems.length === 0, files, problems, preview: await service.preview(id) };
          }
          case "validate": {
            const id = requireId(args.map_id, action);
            const { map, problems } = await service.check(id);
            return {
              ok: true,
              action,
              id,
              valid: map !== null,
              problems,
              ...map === null ? {} : { preview: await service.preview(id) }
            };
          }
          case "render_preview": {
            const id = requireId(args.map_id, action);
            return { ok: true, action, id, preview: await service.preview(id) };
          }
          default:
            throw new MapServiceError(`unknown action "${String(action)}"`);
        }
      } catch (cause) {
        return { ok: false, action, id: args.map_id ?? null, error: message(cause) };
      }
    }
  });
}
function storyTool(service) {
  return defineTool({
    name: "wdw_story",
    description: 'Whale Dream Workshop story: the quest chain, the dialogue trees and the triggers of one map. "read" returns them, "patch" edits them with a list of set/remove operations whose paths start with "quests", "dialogues" or "triggers". Use wdw_map for everything else in the map, then wdw_playtest to see whether the story can still be finished.',
    parameters: {
      map_id: { type: "string", required: true, description: "Map id." },
      action: { type: "string", enum: ["read", "patch"], required: true, description: "What to do." },
      part: { type: "string", enum: ["quests", "dialogues", "triggers"], description: "Read only this part; omit for all three." },
      ops: { type: "array", items: OP, description: 'The edits to apply, in order; only for "patch".' }
    },
    output: {
      schema: { type: "json" },
      render: (_args, value) => {
        if (!value.ok) return blocks([`wdw_story ${value.action} failed: ${value.error ?? "unknown error"}`]);
        if (value.action === "read") {
          const missing = STORY_KEYS.filter((key) => value.story?.[key] === void 0);
          return blocks([
            JSON.stringify(value.story),
            ...missing.length === 0 ? [] : [`this map has no ${missing.join(", ")} file yet`]
          ]);
        }
        return blocks([
          `story of "${value.id}" saved`,
          `valid: ${value.valid === true ? "yes" : "no"}`,
          ...(value.problems ?? []).map((problem) => `- ${problem}`)
        ]);
      },
      presentationMeta: (_args, value) => card(value, "story")
    },
    isConcurrencySafe: (args) => args.action === "read",
    async execute(args) {
      const { action, map_id: id } = args;
      try {
        if (action === "read") {
          const files = await service.files(id);
          const story = {};
          for (const key of STORY_KEYS) {
            if (args.part !== void 0 && args.part !== key) continue;
            const file = files[key];
            if (file !== void 0) story[key] = file;
          }
          return { ok: true, action, id, story };
        }
        const ops = opsOf(args.ops, action);
        for (const op of ops) {
          const head = op.path.split(".")[0];
          if (!STORY_KEYS.includes(head)) {
            throw new MapServiceError(`"${op.path}" is not a story path; wdw_story only edits ${STORY_KEYS.join(", ")}`);
          }
        }
        await service.patch(id, ops);
        const { problems } = await service.check(id);
        return { ok: true, action, id, valid: problems.length === 0, problems, preview: await service.preview(id) };
      } catch (cause) {
        return { ok: false, action, id, error: message(cause) };
      }
    }
  });
}
function playtestTool(service) {
  return defineTool({
    name: "wdw_playtest",
    description: "Whale Dream Workshop headless playtest: a bot plays one map from the spawn point to the end without a screen, and reports whether it can be won, how long it took, and where it got stuck. Run this after every change that touches layout, numbers or story.",
    parameters: {
      map_id: { type: "string", required: true, description: "Map id." },
      max_minutes: { type: "number", description: "Give up after this much game time (default 30)." },
      patience_seconds: { type: "number", description: "Call it stuck after this long without progress (default 30)." }
    },
    timeoutMs: 18e4,
    output: {
      schema: { type: "json" },
      render: (_args, value) => {
        if (!value.ok || value.report === void 0) return blocks([`wdw_playtest failed: ${value.error ?? "unknown error"}`]);
        const { report } = value;
        const lines = [`map "${value.id}": ${report.winnable ? "winnable" : "NOT winnable"} (${report.status}) after ${report.seconds}s, ${report.kills.length} kills`];
        if (report.hero !== null) lines.push(`hero ${report.hero.hp}/${report.hero.maxHp} hp, level ${report.hero.level}`);
        if (report.stuck !== null) lines.push(`stuck: ${report.stuck.reason} at tile (${report.stuck.x},${report.stuck.y})`);
        for (const quest of report.quests) lines.push(`quest ${quest.id}: ${quest.state}`);
        return blocks(lines.concat(report.log.slice(-12)));
      },
      presentationMeta: (_args, value) => ({
        ...card({ action: "playtest", id: value.id, preview: value.preview }, "playtest"),
        ...value.report === void 0 ? {} : {
          winnable: value.report.winnable,
          seconds: value.report.seconds,
          ...value.report.stuck === null ? {} : { stuck: value.report.stuck.reason }
        }
      })
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      try {
        const options = {};
        if (args.max_minutes !== void 0) {
          if (!(args.max_minutes > 0)) throw new MapServiceError("max_minutes must be greater than zero");
          options.maxTicks = Math.round(args.max_minutes * 60 * TICKS_PER_SECOND);
        }
        if (args.patience_seconds !== void 0) {
          if (!(args.patience_seconds > 0)) throw new MapServiceError("patience_seconds must be greater than zero");
          options.patience = Math.round(args.patience_seconds * TICKS_PER_SECOND);
        }
        const report = await service.playtest(args.map_id, options);
        return { ok: true, id: args.map_id, report, preview: await service.preview(args.map_id) };
      } catch (cause) {
        return { ok: false, id: args.map_id, error: message(cause) };
      }
    }
  });
}

// src/host/index.ts
var name = "whale-dream-workshop";
var inject = ["webServer", "tools", "skills"];
var Config = Schema.object({
  lanPort: Schema.natural().max(65535).default(27015).description("Port of the LAN room listener. 0 lets the system choose."),
  lanHost: Schema.string().default("0.0.0.0").description("Address the LAN room listens on."),
  maxPeers: Schema.natural().min(1).max(64).default(8).description("Most connections one LAN room accepts.")
});
var MAPS_DIR = fileURLToPath(new URL("../maps", import.meta.url));
var SKILL_FILE = fileURLToPath(new URL("../skills/wdw-map-design/SKILL.md", import.meta.url));
function apply(ctx, config) {
  ctx.effect(() => {
    let channel;
    const store = new MapStore(MAPS_DIR, userMapsDir());
    const service = new MapService(store);
    const session = new RoomSession({
      version: "0.0.1",
      maxPeers: config.maxPeers,
      source: { read: (id) => store.read(id), list: () => store.list() },
      onChange: () => channel?.publish()
    });
    const room = new LanRoom({
      host: config.lanHost,
      port: config.lanPort,
      maxPeers: config.maxPeers,
      session,
      onChange: () => channel?.publish()
    });
    channel = new PageChannel(room, { read: (id) => store.read(id), list: () => store.list() }, pageEditor(store, service));
    const live = channel;
    const disposers = [
      ctx.webServer.register({
        kind: "exact",
        path: "/wdw/status",
        handler: (request, response) => {
          if (request.method !== "GET" && request.method !== "HEAD") {
            response.writeHead(405, { allow: "GET, HEAD" });
            response.end();
            return;
          }
          const body = JSON.stringify({ name, version: "0.0.1", lan: room.state() });
          response.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
          response.end(request.method === "HEAD" ? void 0 : body);
        }
      }),
      ctx.webServer.registerUpgrade({
        path: PAGE_PATH,
        handler: (request, socket, head) => live.upgrade(request, socket, head)
      }),
      // The same room operations the panel's buttons run, for the agent.
      ctx.tools.register(defineTool2({
        name: "wdw_lan",
        description: 'Whale Dream Workshop LAN room on this machine. "start" opens a listener that other machines on the local network can join with the returned room code; "stop" closes it and releases the port; "status" reports the current state. Returns JSON: running, port, code, addresses, peers, error.',
        parameters: {
          action: { type: "string", enum: ["status", "start", "stop"], required: true, description: "Operation to perform." }
        },
        output: {
          schema: { type: "string" },
          render: (_args, value) => [{ type: "text", text: value }]
        },
        async execute(args) {
          const state = args.action === "start" ? await room.start() : args.action === "stop" ? await room.stop() : room.state();
          return JSON.stringify(state);
        }
      })),
      // Map authoring: one service behind all three tools.
      ctx.tools.register(mapTool(service)),
      ctx.tools.register(storyTool(service)),
      ctx.tools.register(playtestTool(service)),
      ctx.skills.register({
        name: "wdw-map-design",
        description: "Design a Whale Dream Workshop map from a one-line brief: build it from the template, validate it, playtest it headlessly, and fix what the run finds.",
        whenToUse: "The user asks for a new map, a longer or harder map, a themed map, or a change to quests, dialogues or numbers in an existing map.",
        content: readFileSync(SKILL_FILE, "utf8"),
        source: "bundled"
      })
    ];
    return async () => {
      for (const dispose of disposers) dispose();
      await live.close();
      await room.stop();
    };
  }, "whale-dream-workshop: page channel, LAN room and map tools");
}
export {
  Config,
  apply,
  inject,
  name
};
