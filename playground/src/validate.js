export class ValidationSuite {
  constructor(name) {
    this.name = name;
    this.results = [];
    this.startTime = Date.now();
  }

  assert(condition, message) {
    this.results.push({
      pass: !!condition,
      message,
      trace: condition ? null : new Error().stack?.split("\n").slice(2).join("\n"),
    });
    return condition;
  }

  assertEqual(a, b, message) {
    const pass = a === b;
    this.results.push({
      pass,
      message: `${message}: expected [${b}] got [${a}]`,
      trace: pass ? null : new Error().stack?.split("\n").slice(2).join("\n"),
    });
    return pass;
  }

  assertNotEqual(a, b, message) {
    const pass = a !== b;
    this.results.push({
      pass,
      message: `${message}: expected !== [${b}] got [${a}]`,
      trace: pass ? null : new Error().stack?.split("\n").slice(2).join("\n"),
    });
    return pass;
  }

  assertDefined(v, name) {
    return this.assert(v !== undefined && v !== null, `${name} is defined`);
  }

  summary() {
    const total = this.results.length;
    const passed = this.results.filter((r) => r.pass).length;
    const failed = this.results.filter((r) => !r.pass);
    return {
      suite: this.name,
      total,
      passed,
      failed: failed.length,
      score: total > 0 ? Math.round((passed / total) * 100) : 100,
      duration: Date.now() - this.startTime,
      failures: failed.map((r) => ({ message: r.message, trace: r.trace })),
    };
  }
}

export function generateReport(suites) {
  const total = suites.reduce((s, r) => s + r.total, 0);
  const passed = suites.reduce((s, r) => s + r.passed, 0);
  const totalDuration = suites.reduce((s, r) => s + r.duration, 0);
  const overallScore = total > 0 ? Math.round((passed / total) * 100) : 100;

  const lines = [];
  lines.push("=".repeat(50));
  lines.push("  AGStack Logger — Integration Test Report");
  lines.push("=".repeat(50));
  lines.push("");

  for (const suite of suites) {
    const status = suite.failed === 0 ? "PASS" : "FAIL";
    lines.push(`  ${status}  ${suite.suite}`);
    lines.push(`       ${suite.passed}/${suite.total} passed (${suite.duration}ms)`);
    for (const f of suite.failures) {
      lines.push(`       ✗ ${f.message}`);
      if (f.trace) lines.push(`         ${f.trace.split("\n").join("\n         ")}`);
    }
    lines.push("");
  }

  lines.push("-".repeat(50));
  lines.push(`  Total:  ${passed}/${total} passed`);
  lines.push(`  Score:  ${overallScore}/100`);
  lines.push(`  Time:   ${totalDuration}ms`);
  lines.push("-".repeat(50));

  return { overallScore, passed, total, report: lines.join("\n") };
}

export function printReport(suites) {
  const { overallScore, passed, total, report } = generateReport(suites);
  console.log(report);
  return { score: overallScore, passed, total };
}
