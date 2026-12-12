const TOKEN = /\s*(?:(\d+\.?\d*|\.\d+)|([A-Za-z_]\w*)|"([^"]*)"|(&&|\|\||[<>=!]=|[-+*/()<>,]))/y;
const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/']];
const APPLY = {
  '||': (a, b) => Number(a !== 0 || b !== 0),
  '&&': (a, b) => Number(a !== 0 && b !== 0),
  '==': (a, b) => Number(a === b),
  '!=': (a, b) => Number(a !== b),
  '<': (a, b) => Number(a < b),
  '<=': (a, b) => Number(a <= b),
  '>': (a, b) => Number(a > b),
  '>=': (a, b) => Number(a >= b),
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
};

function tokens(text) {
  const found = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.trimEnd().length) {
    const match = TOKEN.exec(text);
    if (!match) throw new Error(`the expression ${text} cannot be read`);
    const [, number, name, quoted, sign] = match;
    if (number !== undefined) found.push({ number: Number(number) });
    else if (name !== undefined) found.push({ name });
    else if (quoted !== undefined) found.push({ quoted });
    else found.push({ sign });
  }
  return found;
}

export function evaluate(text, { variables = {}, functions = {} } = {}) {
  const list = tokens(text);
  let at = 0;
  const fail = () => new Error(`the expression ${text} cannot be read`);
  const takes = (sign) => {
    if (list[at]?.sign !== sign) return false;
    at += 1;
    return true;
  };
  const argument = () => {
    if (list[at]?.quoted === undefined) return level(0);
    at += 1;
    return list[at - 1].quoted;
  };
  const called = (name) => {
    if (!Object.hasOwn(functions, name)) throw new Error(`an expression that calls ${name}`);
    const given = [];
    while (!takes(')')) {
      if (given.length > 0 && !takes(',')) throw fail();
      given.push(argument());
    }
    return functions[name](...given);
  };
  const atom = () => {
    const token = list[at];
    at += 1;
    if (token?.number !== undefined) return token.number;
    if (token?.sign === '-') return -atom();
    if (token?.sign === '(') {
      const inner = level(0);
      if (!takes(')')) throw fail();
      return inner;
    }
    if (token?.name === undefined) throw fail();
    if (takes('(')) return called(token.name);
    if (!Object.hasOwn(variables, token.name))
      throw new Error(`an expression that reads ${token.name}`);
    return variables[token.name];
  };
  function level(depth) {
    if (depth === LEVELS.length) return atom();
    let value = level(depth + 1);
    while (LEVELS[depth].includes(list[at]?.sign)) {
      const { sign } = list[at];
      at += 1;
      value = APPLY[sign](value, level(depth + 1));
    }
    return value;
  }
  const value = level(0);
  if (at !== list.length) throw fail();
  if (!Number.isFinite(value)) throw new Error(`the expression ${text} has no finite value`);
  return value;
}
