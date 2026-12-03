// Shared by the scene and animal sandbox. Ship a catalogue so previews work on static hosts.
export const SOUND_DIR = 'assets/sounds/';
export const SOUND_FILES = new Set([
  "birds_far_1", "birds_far_2", "birds_far_3", "cicadas_loop", "duck_quack_1",
  "duck_quack_2", "duck_quack_3", "elephant_ears_1", "elephant_ears_2", "elephant_rumble_1",
  "elephant_rumble_2", "elephant_rumble_3", "elephant_steps_loop", "elephant_trumpet_1", "elephant_trumpet_2",
  "elephant_trumpet_3", "flamingo_honk_loop", "flock_call_1", "flock_call_2", "flock_call_3",
  "flock_wings_1", "flock_wings_2", "flock_wings_3", "gazelle_bleat_1", "gazelle_bleat_2",
  "gazelle_run_1", "gazelle_run_2", "gazelle_snort_1", "gazelle_snort_2", "gazelle_snort_3",
  "giraffe_browse_1", "giraffe_browse_2", "giraffe_hum_1", "giraffe_hum_2", "giraffe_snort_1",
  "giraffe_snort_2", "giraffe_snort_3", "giraffe_walk_loop", "hippo_grunt_1", "hippo_grunt_2",
  "hippo_grunt_3", "hippo_water_loop", "lion_cub_mew_1", "lion_cub_mew_2", "lion_cub_mew_3",
  "lion_growl_1", "lion_growl_2", "lion_grunt_1", "lion_grunt_2", "lion_grunt_3",
  "lion_purr_1", "lion_purr_2", "lion_roar_1", "lion_roar_2", "lion_roar_3",
  "monkey_call_1", "monkey_call_2", "monkey_call_3", "ostrich_boom_1", "ostrich_boom_2",
  "ostrich_run_1", "ostrich_run_2", "rhino_grunt_1", "rhino_grunt_2", "rhino_grunt_3",
  "rhino_snort_1", "rhino_snort_2", "rhino_snort_3", "rhino_steps_loop", "savanna_day_loop",
  "warthog_grunt_1", "warthog_grunt_2", "warthog_grunt_3", "warthog_squeal_1", "warthog_squeal_2",
  "zebra_gallop_1", "zebra_gallop_2", "zebra_herd_walk_loop", "zebra_snort_2", "zebra_snort_3",
]);
// animal model kind -> its calls: [file base, how loud (0..1), how far it carries (metres where it is at full volume)]
export const CALLS = {
  zebra: [['zebra_call', 0.8, 25], ['zebra_snort', 0.6, 8]],
  elephant: [['elephant_trumpet', 1, 45], ['elephant_rumble', 0.8, 15], ['elephant_ears', 0.5, 6]],
  giraffe: [['giraffe_snort', 0.6, 8], ['giraffe_hum', 0.5, 10], ['giraffe_browse', 0.5, 6]],
  rhino: [['rhino_snort', 0.8, 10], ['rhino_grunt', 0.8, 12]],
  lion: [['lion_roar', 1, 70], ['lion_grunt', 0.9, 40], ['lion_growl', 0.7, 10], ['lion_purr', 0.6, 6]],
  cub: [['lion_cub_mew', 0.6, 6]],
  // added by the animals chat 2026-11-17 (new herds: gazelle, hippo_a/b, ostrich, flamingo)
  gazelle: [['gazelle_snort', 0.6, 8], ['gazelle_bleat', 0.6, 10]],
  hippo: [['hippo_grunt', 1, 40]],
  ostrich: [['ostrich_boom', 0.8, 30]],
  flamingo: [['flamingo_honk_loop', 0.42, 14]],
  baboon: [['monkey_call', 0.8, 30]],
};
export const STEPS = { zebra: 'zebra_herd_walk_loop', elephant: 'elephant_steps_loop', giraffe: 'giraffe_walk_loop', rhino: 'rhino_steps_loop' };
const group = (kind) => kind === 'lion_baby' ? 'cub' : kind.split('_')[0];

export const soundGroup = group;
export function soundTakes(base) {
  return [base, base + '_1', base + '_2', base + '_3'].filter(name => SOUND_FILES.has(name));
}

const stepBuffers = new WeakMap();
export function isolateFootfall(context, source) {
  if (stepBuffers.has(source)) return stepBuffers.get(source);
  const rate = source.sampleRate, samples = source.getChannelData(0);
  const hop = Math.round(rate * .01), limit = Math.min(samples.length, rate * 8);
  const energy = [];
  for (let pos = 0; pos + hop <= limit; pos += hop) {
    let sum = 0;
    for (let i = pos; i < pos + hop; i++) sum += samples[i] ** 2;
    energy.push(Math.sqrt(sum / hop));
  }
  const peak = Math.max(0, ...energy);
  const onset = Math.max(0, energy.findIndex(value => value > peak * .54) - 2) * hop;
  const length = Math.min(Math.round(rate * .24), samples.length - onset);
  const clip = context.createBuffer(1, length, rate), out = clip.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const envelope = Math.min(1, i / (rate * .012)) * Math.min(1, (length - i) / (rate * .09));
    out[i] = samples[onset + i] * envelope;
  }
  stepBuffers.set(source, clip);
  return clip;
}

export function animalFootsteps(kind) {
  return STEPS[soundGroup(kind)];
}

export function animalSoundChoices(kind) {
  const soundKind = soundGroup(kind);
  const calls = (CALLS[soundKind] || []).flatMap(([base]) => soundTakes(base));
  return [...calls, ...soundTakes(STEPS[soundKind])];
}
