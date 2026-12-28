export interface OptionsBrowserApi {
  runtime: {
    sendMessage(message: unknown): Promise<unknown>;
  };
}
