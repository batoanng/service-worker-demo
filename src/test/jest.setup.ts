import '@testing-library/jest-dom';
const { Blob, File } = require('node:buffer');
const {
  ReadableStream,
  ReadableStreamBYOBReader,
  ReadableStreamDefaultReader,
  TextDecoderStream,
  TextEncoderStream,
  TransformStream,
  WritableStream,
  WritableStreamDefaultWriter,
} = require('node:stream/web');
const { TextDecoder, TextEncoder } = require('node:util');

if (typeof globalThis.Blob === 'undefined') {
  globalThis.Blob = Blob;
}

if (typeof globalThis.File === 'undefined') {
  globalThis.File = File;
}

if (typeof globalThis.ReadableStream === 'undefined') {
  globalThis.ReadableStream = ReadableStream;
}

if (typeof globalThis.ReadableStreamBYOBReader === 'undefined') {
  globalThis.ReadableStreamBYOBReader = ReadableStreamBYOBReader;
}

if (typeof globalThis.ReadableStreamDefaultReader === 'undefined') {
  globalThis.ReadableStreamDefaultReader = ReadableStreamDefaultReader;
}

if (typeof globalThis.TextEncoder === 'undefined') {
  globalThis.TextEncoder = TextEncoder;
}

if (typeof globalThis.TextDecoder === 'undefined') {
  globalThis.TextDecoder = TextDecoder;
}

if (typeof globalThis.TextDecoderStream === 'undefined') {
  globalThis.TextDecoderStream = TextDecoderStream;
}

if (typeof globalThis.TextEncoderStream === 'undefined') {
  globalThis.TextEncoderStream = TextEncoderStream;
}

if (typeof globalThis.TransformStream === 'undefined') {
  globalThis.TransformStream = TransformStream;
}

if (typeof globalThis.WritableStream === 'undefined') {
  globalThis.WritableStream = WritableStream;
}

if (typeof globalThis.WritableStreamDefaultWriter === 'undefined') {
  globalThis.WritableStreamDefaultWriter = WritableStreamDefaultWriter;
}

if (typeof globalThis.structuredClone === 'undefined') {
  globalThis.structuredClone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
}

const { Headers, Request, Response, fetch, structuredClone } = require(
  'next/dist/compiled/@edge-runtime/primitives'
) as typeof import('next/dist/compiled/@edge-runtime/primitives');

if (typeof globalThis.fetch === 'undefined') {
  globalThis.fetch = fetch as unknown as typeof globalThis.fetch;
}

if (typeof globalThis.Headers === 'undefined') {
  globalThis.Headers = Headers as typeof globalThis.Headers;
}

if (typeof globalThis.Request === 'undefined') {
  globalThis.Request = Request as typeof globalThis.Request;
}

if (typeof globalThis.Response === 'undefined') {
  globalThis.Response = Response as typeof globalThis.Response;
}

globalThis.structuredClone = structuredClone as typeof globalThis.structuredClone;

Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', {
  configurable: true,
  value: jest.fn(),
  writable: true,
});
