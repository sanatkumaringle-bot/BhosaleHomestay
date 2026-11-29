import { sendJson, withJsonHandler, type ApiRequest, type ApiResponse } from './_lib/http.js';

function handleNotFound(_req: ApiRequest, res: ApiResponse): void {
  sendJson(res, 404, { ok: false, error: 'API route not found.' }, { 'Cache-Control': 'no-store' });
}

export default withJsonHandler(handleNotFound);
