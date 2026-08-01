import * as path from 'node:path';
import * as protoLoader from '@grpc/proto-loader';
import * as grpc from '@grpc/grpc-js';

export interface GrpcInvokeOptions {
  endpoint: string; // host:port
  protoPath: string; // absolute path to a .proto file
  service: string; // dotted service path, e.g. "greet.Greeter"
  method: string; // method name, e.g. "sayHello"
  message: string; // JSON message payload
}

export interface GrpcInvokeResult {
  data: unknown;
  duration: number;
}

/**
 * Minimal unary gRPC client driven by a local .proto file.
 * The proto is loaded with @grpc/proto-loader, the service looked up by its
 * dotted path, and the JSON message sent as the request body.
 */
export async function invokeGrpc(options: GrpcInvokeOptions): Promise<GrpcInvokeResult> {
  if (!path.isAbsolute(options.protoPath)) {
    throw new Error('Provide an absolute path to the .proto file');
  }

  const start = Date.now();
  const packageDefinition = await protoLoader.load(options.protoPath, {
    keepCase: false,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true
  });
  const proto = (grpc.loadPackageDefinition(packageDefinition) as unknown) as Record<string, any>;

  const parts = options.service.split('.').filter(Boolean);
  let serviceObj: any = proto;
  for (const part of parts) {
    serviceObj = serviceObj?.[part];
  }
  if (!serviceObj) {
    throw new Error(`Service "${options.service}" not found in proto file`);
  }

  const client = new serviceObj(
    options.endpoint,
    grpc.credentials.createInsecure()
  );

  let payload: unknown = {};
  try {
    payload = options.message?.trim() ? JSON.parse(options.message) : {};
  } catch {
    throw new Error('gRPC message is not valid JSON');
  }

  const method = camelCase(options.method);
  if (typeof client[method] !== 'function') {
    client.close();
    throw new Error(`Method "${options.method}" not found on service "${options.service}"`);
  }

  const metadata = new grpc.Metadata();

  return new Promise((resolve, reject) => {
    client[method](payload, metadata, (err: grpc.ServiceError | null, response: unknown) => {
      client.close();
      if (err) {
        reject(new Error(`${err.code ?? 'ERR'}: ${err.details ?? err.message}`));
        return;
      }
      resolve({ data: response ?? null, duration: Date.now() - start });
    });
  });
}

function camelCase(name: string): string {
  return name.replace(/[_.-](\w|$)/g, (_m, c) => c.toUpperCase());
}
