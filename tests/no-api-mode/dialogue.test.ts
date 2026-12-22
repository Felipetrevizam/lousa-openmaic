/** Scripted dialogue and browser narration, in the classroom and in the offline file. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scene } from '@/lib/types/stage';
import type { Action } from '@/lib/types/action';
import type { ActionEngine } from '@/lib/action/engine';
import type { AudioPlayer } from '@/lib/utils/audio-player';
import type { PlaybackEngineCallbacks } from '@/lib/playback/types';
import type { ManifestAction } from '@/lib/export/classroom-zip-types';
import { PlaybackEngine } from '@/lib/playback/engine';
import { courseSpeechLocale } from '@/lib/no-api-mode/course-locale';
import { actionsToManifest, rewriteAudioRefsToIds } from '@/lib/export/classroom-zip-utils';
import { actionsToManifest as packageActionsToManifest } from '@/packages/@openmaic/exporter/src/classroom-manifest';
import { prepareStandaloneActions } from '@/lib/export/standalone-html/prepare-manifest';
import { SceneSequencer, type SequencerView } from '@/lib/standalone-player/playback/sequencer';
import { SpeechNarrator } from '@/lib/standalone-player/playback/speech-narrator';
import { PauseGate } from '@/lib/standalone-player/playback/pause-gate';
import { detectSpeechLang } from '@/lib/audio/browser-speech-text';
import { estimateSpeechDurationMs } from '@/lib/choreography/timing';
import { setModelSettingsViewForTests } from '../helpers/model-settings-view';

const LINE = 'E se a parede for mais grossa?';
const say = { id: 's1', type: 'speech', text: LINE, agentId: 'caio' } as Action;

/** A speechSynthesis whose utterances the test starts and ends by hand. */
function stubSpeech() {
  const spoken: SpeechSynthesisUtterance[] = [];
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      lang = '';
      constructor(public text: string) {}
    },
  );
  const speechSynthesis = {
    getVoices: () => [{ voiceURI: 'v', lang: 'pt-BR' }],
    cancel: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    speak: (utterance: SpeechSynthesisUtterance) => spoken.push(utterance),
  };
  vi.stubGlobal('speechSynthesis', speechSynthesis);
  vi.stubGlobal('window', { speechSynthesis });
  return spoken;
}
const fire = (utterance: SpeechSynthesisUtterance, event: 'onstart' | 'onend') =>
  (utterance[event] as (() => void) | null)?.();

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setModelSettingsViewForTests(null);
});
const flush = () => vi.advanceTimersByTimeAsync(0);

describe('classroom playback', () => {
  function engineFor(actions: Action[], callbacks: PlaybackEngineCallbacks) {
    setModelSettingsViewForTests({ tts: { registryId: 'browser-native-tts' } });
    return new PlaybackEngine(
      [{ id: 'scene', stageId: 'stage', type: 'slide', order: 1, actions } as Scene],
      {
        execute: vi.fn(async () => {}),
        clearEffects: vi.fn(),
        resetPlaybackVisualState: vi.fn(),
      } as unknown as ActionEngine,
      {
        play: vi.fn(async () => false),
        onEnded: vi.fn(),
        stop: vi.fn(),
        pause: vi.fn(),
      } as unknown as AudioPlayer,
      callbacks,
    );
  }

  it('names the speaker of each line and speaks in the course language', async () => {
    const spoken = stubSpeech();
    const onSpeechStart = vi.fn();
    const engine = engineFor([say], { onSpeechStart, getSpeechLocale: () => 'pt-BR' });
    engine.start();
    await flush();
    expect(onSpeechStart).toHaveBeenCalledWith(LINE, 'caio');
    expect(spoken[0]!.lang).toBe('pt-BR');
    engine.stop();
  });

  it('skips a live discussion when told to', async () => {
    const onProactiveShow = vi.fn();
    const onComplete = vi.fn();
    const discussion = { id: 'd', type: 'discussion', topic: 'T' } as Action;
    const engine = engineFor([discussion], {
      onProactiveShow,
      onComplete,
      skipDiscussions: () => true,
    });
    engine.start();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(onProactiveShow).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalled();
  });

  it.each([
    [true, 'keeps the reading time of a line no voice spoke'],
    [false, 'moves on at once, as before, when not asked to pace'],
  ])('paceUnspokenLines=%s: %s', async (paced) => {
    const spoken = stubSpeech();
    const onComplete = vi.fn();
    const engine = engineFor([say], { onComplete, paceUnspokenLines: () => paced });
    engine.start();
    await flush();
    fire(spoken[0]!, 'onend');
    await flush();
    expect(onComplete).toHaveBeenCalledTimes(paced ? 0 : 1);
    await vi.advanceTimersByTimeAsync(estimateSpeechDurationMs(LINE) + 5_000);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('export', () => {
  const index = new Map([
    ['helena', 0],
    ['caio', 1],
  ]);

  it.each([
    ['the app', actionsToManifest],
    ['the exporter package', packageActionsToManifest],
  ])('%s carries the speaker through export and import', (_name, toManifest) => {
    const exported = (toManifest as typeof actionsToManifest)([say], new Map(), index);
    expect(exported[0]).toMatchObject({ text: LINE, agentIndex: 1 });
    expect(exported[0]).not.toHaveProperty('agentId');
    const [imported] = rewriteAudioRefsToIds(exported, {}, { agentIds: ['new-1', 'new-2'] });
    expect(imported).toEqual({ id: 's1', type: 'speech', text: LINE, agentId: 'new-2' });
  });

  it('puts the name of a character who is not the teacher in the offline file', () => {
    const lines = [
      { id: 'a', type: 'speech', text: 'Olá', agentIndex: 0 },
      { id: 'b', type: 'speech', text: LINE, agentIndex: 1 },
    ] as unknown as ManifestAction[];
    const agents = [
      { name: 'Helena', role: 'teacher' },
      { name: 'Caio', role: 'student' },
    ];
    const prepared = prepareStandaloneActions(lines, undefined, undefined, agents as never);
    expect(prepared[0]).not.toHaveProperty('speaker');
    expect(prepared[1]).toMatchObject({ text: LINE, speaker: 'Caio' });
  });
});

describe('offline player', () => {
  const line = [{ id: 'b', type: 'speech', text: LINE, speaker: 'Caio' }] as never;

  it('shows the speaker and waits for the voice, not the reading timer', async () => {
    const views: SequencerView[] = [];
    let spoken!: (value: boolean) => void;
    const speak = vi.fn(() => new Promise<boolean>((resolve) => (spoken = resolve)));
    const sequencer = new SceneSequencer({
      playAudio: vi.fn(),
      playVideo: vi.fn(),
      sendWidgetMessage: vi.fn(),
      onView: (view) => views.push(view),
      speak,
    });
    const done = sequencer.play(line);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(views.at(-1)).toMatchObject({ caption: LINE, speaker: 'Caio' });
    spoken(true);
    expect(await done).toBe('completed');
    expect(views.at(-1)).toEqual({ caption: null, effects: {}, discussion: null });
  });

  it('reports a line spoken only when the voice really started', async () => {
    const spoken = stubSpeech();
    const control = { signal: new AbortController().signal, gate: new PauseGate() };
    const narrator = new SpeechNarrator('pt-BR');

    const silent = narrator.speak(LINE, control);
    await flush();
    fire(spoken[0]!, 'onend');
    expect(await silent).toBe(false);

    const heard = narrator.speak(LINE, control);
    await flush();
    fire(spoken[1]!, 'onstart');
    fire(spoken[1]!, 'onend');
    expect(await heard).toBe(true);
    expect(spoken[1]!.lang).toBe('pt-BR');
  });
});

it('reads the language tag a course names', () => {
  expect(courseSpeechLocale('Idioma da aula: pt-BR. Escreva em português.')).toBe('pt-BR');
  expect(courseSpeechLocale('Teach in zh-Hant-TW')).toBe('zh-Hant-TW');
  expect(courseSpeechLocale('Teach in English')).toBeUndefined();
  expect(courseSpeechLocale(undefined)).toBeUndefined();
});

it('never takes Portuguese narration for Vietnamese', () => {
  expect(detectSpeechLang('E a parede oferece uma resistência.', 'pt-BR')).toBe('pt-BR');
  expect(detectSpeechLang('Você vê?', 'pt-PT')).toBe('pt-PT');
  expect(detectSpeechLang('Xin chào các bạn, tôi là giáo viên', 'pt-BR')).toBe('vi-VN');
});
