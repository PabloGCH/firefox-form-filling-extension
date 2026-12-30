import { isBackgroundResponse } from '../shared/BackgroundResponse';
import type {
  BackgroundRequest,
  ContentPortMessage,
  ContentResponse,
  ContentState,
  FieldDescriptor,
  FillReadiness,
  ModelFillSuggestion,
} from '../shared/contracts';
import { CONTENT_PORT_NAME } from '../shared/ContentProtocol';
import { AppError, toErrorPayload } from '../shared/errors';
import { ContentAgent } from './ContentAgent';
import { parseContentRequest } from './ContentRequestParser';
import type { FieldExtractor } from './FieldExtractor';

export interface ContentPort {
  readonly name?: string;
  postMessage(message: unknown): void;
  onDisconnect?: {
    addListener(listener: () => void): void;
  };
}

export interface ContentBrowserApi {
  runtime: {
    onMessage: {
      addListener(
        listener: (message: unknown) => Promise<unknown> | void,
      ): void;
    };
    onConnect: {
      addListener(listener: (port: ContentPort) => void): void;
    };
    sendMessage(message: unknown): Promise<unknown>;
  };
}

export interface ContentInstallOptions {
  global?: object;
  document?: Document;
  extractor?: FieldExtractor;
}

export interface ContentInstallation {
  agent: ContentAgent;
}

const INSTALL_MARKER = '__formFillerContentInstalled__';

export function handleContentRequest(
  agent: ContentAgent,
  raw: unknown,
): ContentResponse {
  try {
    const request = parseContentRequest(raw);
    switch (request.type) {
      case 'getState':
        return { ok: true, data: agent.getState() };
      case 'startSelection':
        return { ok: true, data: agent.startSelection() };
      case 'cancelSelection':
        return { ok: true, data: agent.cancelSelection() };
      case 'startFill':
        return { ok: true, data: agent.startFill() };
    }
  } catch (error) {
    return { ok: false, error: toErrorPayload(error) };
  }
}

async function sendBackgroundRequest(
  api: ContentBrowserApi,
  request: BackgroundRequest,
): Promise<unknown> {
  const rawResponse = await api.runtime.sendMessage(request);
  if (!isBackgroundResponse(rawResponse)) {
    throw new AppError(
      'unknown',
      'The extension background did not return a valid response.',
    );
  }
  if (!rawResponse.ok) {
    throw AppError.fromPayload(rawResponse.error);
  }
  return rawResponse.data;
}

async function requestFills(
  api: ContentBrowserApi,
  fields: FieldDescriptor[],
): Promise<ModelFillSuggestion[]> {
  const data = await sendBackgroundRequest(api, { type: 'generateFills', fields });
  if (!Array.isArray(data)) {
    throw new AppError('parse', 'The model response did not contain fill suggestions.');
  }
  return data as ModelFillSuggestion[];
}

function parseFillReadiness(data: unknown): FillReadiness {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new AppError('parse', 'The fill readiness response was invalid.');
  }
  const record = data as Record<string, unknown>;
  const missing = record.missing;
  if (
    typeof record.ready !== 'boolean' ||
    !Array.isArray(missing) ||
    missing.some((item) => item !== 'source' && item !== 'model')
  ) {
    throw new AppError('parse', 'The fill readiness response was invalid.');
  }
  return { ready: record.ready, missing: missing as FillReadiness['missing'] };
}

async function requestReadiness(api: ContentBrowserApi): Promise<FillReadiness> {
  return parseFillReadiness(await sendBackgroundRequest(api, { type: 'getFillReadiness' }));
}

export function installContent(
  api: ContentBrowserApi,
  options: ContentInstallOptions = {},
): ContentInstallation | null {
  const globalRecord = (options.global ?? globalThis) as Record<string, unknown>;
  if (globalRecord[INSTALL_MARKER]) {
    return null;
  }

  const agent = new ContentAgent({
    document: options.document ?? document,
    extractor: options.extractor,
    requestFills: (fields) => requestFills(api, fields),
    requestReadiness: () => requestReadiness(api),
  });
  const ports = new Set<ContentPort>();

  const postState = (port: ContentPort, state: ContentState): void => {
    const message: ContentPortMessage = { type: 'state', state };
    try {
      port.postMessage(message);
    } catch {
      ports.delete(port);
    }
  };

  const broadcast = (state: ContentState): void => {
    for (const port of Array.from(ports)) {
      postState(port, state);
    }
  };

  api.runtime.onMessage.addListener((message: unknown) =>
    Promise.resolve(handleContentRequest(agent, message)),
  );
  api.runtime.onConnect.addListener((port) => {
    if (port.name !== CONTENT_PORT_NAME) {
      return;
    }
    ports.add(port);
    port.onDisconnect?.addListener(() => {
      ports.delete(port);
    });
    postState(port, agent.getState());
  });
  agent.onState(broadcast);
  globalRecord[INSTALL_MARKER] = true;
  return { agent };
}
