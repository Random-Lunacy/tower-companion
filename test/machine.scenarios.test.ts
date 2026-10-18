import { describe, expect, it } from 'vitest';
import { FlowChecker, haveListing, haveRom } from './helpers/rig.ts';
import { bootTower, ram, startGame, tapAndWait, waitText } from './helpers/tower.ts';

describe.skipIf(!haveRom)('tower scenarios (real ROM)', () => {
  it('powers on to a flashing "--" prompt with lamps off and no sound', () => {
    const m = bootTower();
    waitText(m, '--', 2000);
    expect(m.lamps.text).toBe('---');
    m.runMs(1000);
    expect(m.speaker.edges.length).toBe(0);
  });

  it('homes the drum, lights the three lamps in turn with beeps, and prompts for level', () => {
    const m = bootTower();
    waitText(m, '--', 2000);
    m.tap('yes', 120, 50);
    const lampOrder: string[] = [];
    m.runUntil(() => {
      const l = m.lamps.text;
      if (l !== '---' && lampOrder[lampOrder.length - 1] !== l) lampOrder.push(l);
      return m.displayText === 'L1';
    }, 30000);
    expect(lampOrder).toEqual(['U--', '-M-', '--L']);
    expect(m.speaker.edges.length).toBeGreaterThan(100);
    expect(m.drum.detent).toBe(0);
    // ROTDRUM landmark from the listing: position 0; last short pulse measured 38 => threshold 0x4C
    expect([ram(m, 0, 0), ram(m, 1, 0), ram(m, 2, 0)]).toEqual([0, 4, 12]);
  });

  it('cycles the level with No, confirms with Yes, then selects the player count', () => {
    const m = bootTower();
    m.runMs(500);
    m.tap('yes', 120, 50);
    waitText(m, 'L1', 30000);
    tapAndWait(m, 'no', 'L2');
    tapAndWait(m, 'no', 'L3');
    tapAndWait(m, 'no', 'L4');
    tapAndWait(m, 'no', 'L1');
    tapAndWait(m, 'yes', 'P1');
    tapAndWait(m, 'no', 'P2');
    tapAndWait(m, 'no', 'P3');
    tapAndWait(m, 'no', 'P4');
    tapAndWait(m, 'no', 'P1');
  });

  it('starts a 2-player game and shows each starting resource with its lamp and drum position', () => {
    const m = bootTower();
    startGame(m, 2);
    tapAndWait(m, 'inventory', '10'); // warriors
    expect([m.lamps.text, m.drum.detent]).toEqual(['U--', 1]);
    waitText(m, '24', 10000); // food (after one turn's consumption) shown with the middle lamp
    expect([m.lamps.text, m.drum.detent]).toEqual(['-M-', 1]);
    m.runMs(300);
    m.tap('inventory', 120, 50);
    waitText(m, '30', 10000); // gold, lower lamp, drum position 2
    expect([m.lamps.text, m.drum.detent]).toEqual(['--L', 2]);
  });

  it('Move resolves to the end-of-turn prompt, and No passes to player 2', () => {
    const m = bootTower();
    startGame(m, 2);
    m.tap('move', 120, 50);
    waitText(m, '-1', 60000);
    m.runMs(300);
    m.tap('no', 120, 50);
    waitText(m, ' 2', 20000);
  });

  it('is deterministic: the same script gives the same machine state', () => {
    const run = () => {
      const m = bootTower({ ram: { seed: 7 } });
      m.runMs(500);
      m.tap('yes', 120, 50);
      m.runMs(15000);
      return [m.cpu.cycles, m.cpu.address, Array.from(m.cpu.ram).join(','), m.speaker.edges.length, m.displayText];
    };
    expect(run()).toEqual(run());
  });
});

describe.skipIf(!haveRom || !haveListing)('control-flow check across a whole play session (needs the local listing map)', () => {
  it('every taken BR/CALL hits its listing label, every RETN returns to its caller, and the stack never over/underflows', () => {
    const m = bootTower({ ram: { seed: 3 } });
    const flow = new FlowChecker();
    const realStep = m.step.bind(m);
    m.step = () => flow.step(m.cpu, () => realStep());
    startGame(m, 2);
    for (const key of ['inventory', 'inventory', 'inventory', 'clear'] as const) {
      m.runMs(300);
      m.tap(key, 120, 50);
      m.runMs(4000);
    }
    m.tap('move', 120, 50);
    waitText(m, '-2', 60000); // player 2's move resolved; end-of-turn prompt
    expect(flow.mismatches.slice(0, 5)).toEqual([]);
    expect(m.cpu.stackOverflows).toBe(0);
    expect(m.cpu.stackUnderflows).toBe(0);
    console.log(`flow check: ${flow.visited.size} distinct instruction addresses executed, ${flow.notTakenCalls} not-taken CALLs`);
  });
});

describe.skipIf(!haveRom)('power cycle', () => {
  it('blanks the display, lamps and motor, then boots back to the "--" prompt', () => {
    const m = bootTower();
    startGame(m, 2);
    m.tap('inventory', 120, 50);
    waitText(m, '10', 10000);
    expect(m.lamps.upper).toBe(true);

    m.powerOn();
    expect(m.displayText).toBe('  ');
    expect(m.lamps.text).toBe('---');
    expect(m.drum.motor).toBe(false);
    waitText(m, '--', 2000);
    // and the game starts over
    m.runMs(300);
    m.tap('yes', 120, 50);
    waitText(m, 'L1', 30000);
  });
});

describe.skipIf(!haveRom)('power-on display', () => {
  it('goes straight to the "--" prompt without a stray digit (zero power-on RAM)', () => {
    const m = bootTower();
    const seen: string[] = [];
    for (let t = 0; t < 1000; t++) {
      m.runMs(1);
      if (seen[seen.length - 1] !== m.displayText) seen.push(m.displayText);
    }
    expect(seen.some((s) => /\d/.test(s))).toBe(false);
    expect(seen).toContain('--');
  });

  it('varies the game with key timing even from a fixed power-on state', () => {
    const outcome = (extraMs: number) => {
      const m = bootTower();
      startGame(m, 1);
      m.runMs(extraMs);
      return [m.cpu.ram[(3 << 4) | 0], m.cpu.ram[(3 << 4) | 1], m.cpu.ram[(3 << 4) | 2]].join(',');
    };
    expect(new Set([0, 37, 120, 333].map(outcome)).size).toBeGreaterThan(1);
  });
});
