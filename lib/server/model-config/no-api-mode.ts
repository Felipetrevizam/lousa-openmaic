/**
 * The model configuration of the no-API mode (`OPENMAIC_NO_API_MODE`), in the
 * format of `openmaic.yml`: the browser's own voice for narration, and nothing
 * that calls a model. Every slot is locked and users may not add keys, so a
 * provider saved earlier in the workspace, or a key sent with a request,
 * cannot bring one back.
 */
export const NO_API_MODE_YML = `
providers:
  browser-voice:
    preset: browser-native-tts
slots:
  tts: browser-voice
  llm: null
  image: null
  video: null
  webSearch: null
lock: all
allowUserKeys: false
`;
