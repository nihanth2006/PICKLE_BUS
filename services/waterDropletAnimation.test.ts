import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DROPLET_PARTICLES,
  evaluateDropletFrame,
  evaluateGlassPanelFrame,
} from './waterDropletAnimation';

test('assembling animation coalesces droplets inward into solid glass panel', () => {
  const particle = DEFAULT_DROPLET_PARTICLES[0];

  const startPanel = evaluateGlassPanelFrame('assembling', 0);
  const endPanel = evaluateGlassPanelFrame('assembling', 1);
  assert.equal(startPanel.opacity, 0);
  assert.equal(endPanel.opacity, 1);
  assert.equal(endPanel.scale, 1);

  const startDroplet = evaluateDropletFrame(particle, 'assembling', 0.15);
  const endDroplet = evaluateDropletFrame(particle, 'assembling', 1);
  assert.ok(startDroplet.opacity > 0);
  assert.equal(endDroplet.opacity, 0);
  assert.equal(endDroplet.x, particle.dockX);
  assert.equal(endDroplet.y, particle.dockY);
});

test('dissolving animation bursts water droplets outward and fades glass panel cleanly', () => {
  const particle = DEFAULT_DROPLET_PARTICLES[0];

  const startPanel = evaluateGlassPanelFrame('dissolving', 0);
  const midPanel = evaluateGlassPanelFrame('dissolving', 0.45);
  const endPanel = evaluateGlassPanelFrame('dissolving', 1);
  assert.equal(startPanel.opacity, 1);
  assert.ok(midPanel.opacity > 0 && midPanel.opacity < 1);
  assert.equal(endPanel.opacity, 0);

  const midDroplet = evaluateDropletFrame(particle, 'dissolving', 0.4);
  const endDroplet = evaluateDropletFrame(particle, 'dissolving', 1);
  assert.ok(midDroplet.opacity > 0.4);
  assert.equal(endDroplet.opacity, 0);
  assert.equal(endDroplet.x, particle.burstX);
  assert.equal(endDroplet.y, particle.burstY);
});
