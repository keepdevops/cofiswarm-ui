import { defaultSlots } from './BrewSlotsPerServer';

const llama = '/models/llama-8b.gguf';

test('blank slot count uses the catalog when the model has one', () => {
  const models = [{ path: llama, slots: 5 }];
  expect(defaultSlots(models, llama, 6)).toBe(5);
});

test('blank slot count falls back to the agent count', () => {
  expect(defaultSlots([{ path: llama }], llama, 6)).toBe(6);
  expect(defaultSlots([], llama, 1)).toBe(1);
});
