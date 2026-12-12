import { describe, expect, it } from 'vitest';
import { evaluate } from './hologramExpression.mjs';

const REST = {
  variables: { shipSpeed: 0, shipMaxSpeed: 250, IsWarping: 0 },
  functions: { min: Math.min, max: Math.max, ShipSpeed: () => 0, StateTime: () => Infinity },
};

describe('evaluate', () => {
  it('works out arithmetic with the usual precedence', () => {
    expect(evaluate('1 + 2 * 3 - 4 / 8', REST)).toBeCloseTo(6.5);
    expect(evaluate('-(1 + 2) * .5', REST)).toBeCloseTo(-1.5);
  });

  it('reads variables and calls functions', () => {
    expect(evaluate('min(1.0, (shipSpeed*0.5)/max(shipMaxSpeed, 1.0))', REST)).toBe(0);
    expect(evaluate('max(2, shipMaxSpeed / 100)', REST)).toBeCloseTo(2.5);
  });

  it('answers comparisons and joins them, as 1 or 0', () => {
    expect(evaluate('ShipSpeed()<=0', REST)).toBe(1);
    expect(evaluate('ShipSpeed()>0.1 && StateTime()>1', REST)).toBe(0);
    expect(evaluate('IsWarping != 1 && StateTime() > 4', REST)).toBe(1);
    expect(evaluate('IsWarping == 1 || (StateTime() >= 4)', REST)).toBe(1);
  });

  it('takes a quoted name as an argument', () => {
    const functions = { CurveSetTime: (name) => (name === 'a/b' ? 3 : 0) };
    expect(evaluate('CurveSetTime("a/b") + 1', { functions })).toBe(4);
  });

  it('refuses a name it was not given', () => {
    expect(() => evaluate('speed * 2', REST)).toThrow('speed');
    expect(() => evaluate('noise(1)', REST)).toThrow('noise');
  });

  it('negates a call and a bracket', () => {
    expect(evaluate('-min(1, 2)', REST)).toBe(-1);
    expect(evaluate('2 - -max(1, 2)', REST)).toBe(4);
  });

  it('refuses a value that is not a finite number', () => {
    expect(() => evaluate('1 / shipSpeed', REST)).toThrow('no finite value');
    expect(() => evaluate('shipSpeed / shipSpeed', REST)).toThrow('no finite value');
    expect(() => evaluate('StateTime()', REST)).toThrow('no finite value');
    expect(evaluate('StateTime() > 1 / shipSpeed', REST)).toBe(0);
  });

  it('refuses the names every object has', () => {
    for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
      expect(() => evaluate(name, REST)).toThrow(`reads ${name}`);
      expect(() => evaluate(`${name}(1)`, REST)).toThrow(`calls ${name}`);
    }
  });

  it('refuses the signs and number forms it does not read', () => {
    for (const text of ['!IsWarping', '+1', '1e3', '2 ** 3', '1 % 2'])
      expect(() => evaluate(text, REST)).toThrow('cannot be read');
  });

  it('refuses a call whose argument is not an expression, however deep', () => {
    expect(() => evaluate('min(max(1, ), 2)', REST)).toThrow('cannot be read');
    expect(() => evaluate('min(max(1 2), 2)', REST)).toThrow('cannot be read');
    expect(() => evaluate('min(1, noise(2))', REST)).toThrow('calls noise');
    expect(() => evaluate('min(1, 2', REST)).toThrow('cannot be read');
  });

  it('refuses text that is not an expression', () => {
    expect(() => evaluate('1 +', REST)).toThrow();
    expect(() => evaluate('1 2', REST)).toThrow();
    expect(() => evaluate('POSITION + VELOCITY_minSpeed 02', REST)).toThrow();
  });
});
