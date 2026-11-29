import { getAuthenticatedUser } from '../_shared/auth.js';
import { createGateway, generateText } from 'ai';
import { createOllama } from 'ollama-ai-provider-v2';

function getModel(env) {
  if (env.AI_PROVIDER === 'ollama') {
    if (!env.OLLAMA_BASE_URL || !env.OLLAMA_MODEL)
      throw new Error('OllamaのURLまたはモデルが設定されていません。');
    return createOllama({ baseURL: env.OLLAMA_BASE_URL })(env.OLLAMA_MODEL);
  }
  if (env.AI_PROVIDER === 'gateway') {
    if (!env.VERCEL_AI_GATEWAY_API_KEY)
      throw new Error('Vercel AI Gatewayのサーバーキーが設定されていません。');
    return createGateway({ apiKey: env.VERCEL_AI_GATEWAY_API_KEY })('openai/gpt-5-nano');
  }
  throw new Error('AI_PROVIDERはollamaまたはgatewayに設定してください。');
}

function validateSuggestion(value) {
  if (!value || typeof value !== 'object') throw new Error('提案データが不正です。');
  const requiredStrings = ['summary', 'inferredIntent', 'structureType', 'diagramType', 'reason'];
  for (const key of requiredStrings) {
    if (typeof value[key] !== 'string' || !value[key].trim())
      throw new Error(`提案の${key}が不足しています。`);
  }
  if (!Array.isArray(value.relationships) || !Array.isArray(value.benefits) || !Array.isArray(value.uncertainties))
    throw new Error('提案の配列データが不正です。');
  if (!Array.isArray(value.operations) || value.operations.length > 40)
    throw new Error('提案の変更操作が不正です。');
  for (const operation of value.operations) {
    if (!operation || typeof operation.type !== 'string' || !['addShape', 'moveShape', 'addConnection', 'removeShape'].includes(operation.type))
      throw new Error('未対応または不正な変更操作です。');
  }
  return value;
}

export async function onRequestPost({ request, env }) {
  const auth = await getAuthenticatedUser(request, env);
  if (auth.response) return auth.response;
  let input;
  try { input = await request.json(); } catch {
    return Response.json({ error: 'リクエスト形式が正しくありません。' }, { status: 400 });
  }
  if (!input?.sceneGraph || !input?.revision)
    return Response.json({ error: '分析対象のリビジョンとScene Graphが必要です。' }, { status: 400 });
  let model;
  try { model = getModel(env); } catch (error) {
    return Response.json({ error: error.message }, { status: 503 });
  }
  const system = `あなたは手書きメモの図解構造を提案する編集アシスタントです。
元のメモに存在しない事実や因果関係を追加しないでください。
推測と確定情報を区別し、不確実な点を明示してください。
必ずJSONだけを返してください。日本語で書いてください。
schema: {"summary":string,"inferredIntent":string,"structureType":string,"relationships":[string],"uncertainties":[string],"confidence":number,"diagramType":"flowchart|tree|causal|grouped","reason":string,"benefits":[string],"operations":[{"type":"addShape|moveShape|addConnection|removeShape","id":string,"shapeType"?:string,"position"?:{"x":number,"y":number},"sourceId"?:string,"targetId"?:string,"label"?:string}],"requiresConfirmation":boolean}
座標は0以上、幅730、高さ2000以内の範囲で扱います。存在しない図形IDは参照しないでください。`;
  try {
    const result = await generateText({
      model,
      system,
      prompt: JSON.stringify({ revision: input.revision, sceneGraph: input.sceneGraph }),
      maxOutputTokens: 900,
    });
    const jsonStart = result.text.indexOf('{');
    const jsonText = jsonStart >= 0 ? result.text.slice(jsonStart) : result.text;
    const parsed = validateSuggestion(JSON.parse(jsonText));
    return Response.json(parsed);
  } catch (error) {
    console.error('AI diagram suggestion failed:', error);
    return Response.json({ error: '図解の提案を生成できませんでした。入力内容を確認するか、設定を確認してください。' }, { status: 502 });
  }
}
