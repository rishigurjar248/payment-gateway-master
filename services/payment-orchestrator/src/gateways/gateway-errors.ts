export class GatewayTimeoutError extends Error {
  constructor(public readonly gatewayName: string) {
    super(`Gateway ${gatewayName} timed out`);
    this.name = 'GatewayTimeoutError';
  }
}

export class GatewayFailureError extends Error {
  constructor(
    public readonly gatewayName: string,
    public readonly code: string,
  ) {
    super(`Gateway ${gatewayName} failed with ${code}`);
    this.name = 'GatewayFailureError';
  }
}
