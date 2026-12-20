import { HttpResponseOutput, TestResult, TestRule } from "../types";

function getJsonPathValue(obj: unknown, path: string): unknown {
  const cleaned = path.trim().replace(/^\$\.?/, "");
  if (!cleaned) return obj;
  const segments = cleaned
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter(Boolean);
  let cur: unknown = obj;
  for (const seg of segments) {
    if (cur === null || cur === undefined || typeof cur !== "object") {
      return undefined;
    }
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

export function evaluateTests(
  rules: TestRule[],
  response: HttpResponseOutput
): TestResult[] {
  let parsedJson: unknown = undefined;
  if (response.isJson && response.body) {
    try {
      parsedJson = JSON.parse(response.body);
    } catch {
      parsedJson = undefined;
    }
  }

  return rules
    .filter((r) => r.enabled)
    .map((rule) => {
      let rawActual: unknown;
      let label = "";

      if (rule.target === "status") {
        rawActual = response.status;
        label = `status ${rule.operator} ${rule.expected}`;
      } else if (rule.target === "duration") {
        rawActual = response.durationMs;
        label = `duration ${rule.operator} ${rule.expected}ms`;
      } else if (rule.target === "body") {
        rawActual = response.body;
        label = `body ${rule.operator} "${rule.expected}"`;
      } else {
        rawActual =
          parsedJson !== undefined
            ? getJsonPathValue(parsedJson, rule.property || "$")
            : undefined;
        label = `${rule.property || "$"} ${rule.operator}${
          rule.operator === "exists" ? "" : ` ${rule.expected}`
        }`;
      }

      const actualStr =
        rawActual === undefined
          ? "undefined"
          : typeof rawActual === "object"
            ? JSON.stringify(rawActual)
            : String(rawActual);

      let passed = false;
      switch (rule.operator) {
        case "exists":
          passed = rawActual !== undefined && rawActual !== null;
          break;
        case "eq":
          passed = actualStr === rule.expected;
          break;
        case "neq":
          passed = actualStr !== rule.expected;
          break;
        case "gt":
          passed = Number(rawActual) > Number(rule.expected);
          break;
        case "lt":
          passed = Number(rawActual) < Number(rule.expected);
          break;
        case "contains":
          passed = actualStr.toLowerCase().includes(rule.expected.toLowerCase());
          break;
        default:
          passed = false;
      }

      return {
        ruleId: rule.id,
        label,
        passed,
        actual: actualStr.length > 80 ? `${actualStr.slice(0, 80)}...` : actualStr,
        message: passed ? "通过" : `期望 ${rule.expected}，实际 ${actualStr}`,
      };
    });
}
