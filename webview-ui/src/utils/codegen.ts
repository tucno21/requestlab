/**
 * Generate typed model definitions from a JSON response body, in the same
 * spirit as Postman/Bruno "Generate Types" / quicktype.
 *
 * Languages (alphabetical, TypeScript by default in the UI):
 *   C#, Dart, Go, Java, Kotlin, Python, TypeScript
 */

export type CodegenLanguage = 'typescript' | 'csharp' | 'dart' | 'go' | 'java' | 'kotlin' | 'python';

/** Order is alphabetical; the UI defaults the selector to TypeScript. */
export const CODEGEN_LANGUAGES: Array<{ id: CodegenLanguage; label: string; monaco: string }> = [
  { id: 'csharp', label: 'C#', monaco: 'csharp' },
  { id: 'dart', label: 'Dart', monaco: 'dart' },
  { id: 'go', label: 'Go', monaco: 'go' },
  { id: 'java', label: 'Java', monaco: 'java' },
  { id: 'kotlin', label: 'Kotlin', monaco: 'kotlin' },
  { id: 'python', label: 'Python', monaco: 'python' },
  { id: 'typescript', label: 'TypeScript', monaco: 'typescript' }
];

type TypeDesc =
  | { kind: 'string' }
  | { kind: 'number'; int: boolean }
  | { kind: 'boolean' }
  | { kind: 'null' }
  | { kind: 'array'; item: TypeDesc }
  | { kind: 'object'; name: string; fields: Array<{ key: string; desc: TypeDesc }> };

interface ObjectDef {
  name: string;
  fields: Array<{ key: string; desc: TypeDesc }>;
}

/* --------------------------------- naming --------------------------------- */

function toPascalCase(key: string): string {
  const words = key
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return 'Object';
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join('');
}

function toCamelCase(key: string): string {
  const pascal = toPascalCase(key);
  return pascal[0].toLowerCase() + pascal.slice(1);
}

function isIdentifier(s: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(s);
}

/* ------------------------------- inference -------------------------------- */

function inferType(value: unknown, path: string[], registry: ObjectDef[]): TypeDesc {
  if (value === null || value === undefined) return { kind: 'null' };
  const t = typeof value;
  if (t === 'string') return { kind: 'string' };
  if (t === 'boolean') return { kind: 'boolean' };
  if (t === 'number') return { kind: 'number', int: Number.isInteger(value) };
  if (Array.isArray(value)) {
    const sample = value.find((v) => v !== null && v !== undefined);
    return { kind: 'array', item: sample === undefined ? { kind: 'null' } : inferType(sample, path, registry) };
  }
  if (t === 'object') {
    const name = path.length === 0 ? 'RootObject' : toPascalCase(path.join('_'));
    const existing = registry.find((o) => o.name === name);
    if (existing) return { kind: 'object', name, fields: existing.fields };
    const fields = Object.entries(value as Record<string, unknown>).map(([key, v]) => ({
      key,
      desc: inferType(v, [...path, key], registry)
    }));
    registry.push({ name, fields });
    return { kind: 'object', name, fields };
  }
  return { kind: 'string' };
}

/* ------------------------------ renderers --------------------------------- */

function tsType(d: TypeDesc): string {
  switch (d.kind) {
    case 'string':
      return 'string';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'array':
      return `${tsType(d.item)}[]`;
    case 'object':
      return d.name;
  }
}

function renderTypeScript(objects: ObjectDef[]): string {
  const parts = objects.map((o) => {
    const fields = o.fields
      .map((f) => {
        const ident = isIdentifier(f.key) ? f.key : `'${f.key}'`;
        return `  ${ident}: ${tsType(f.desc)};`;
      })
      .join('\n');
    return `export interface ${o.name} {\n${fields}\n}`;
  });
  return parts.join('\n\n');
}

function csharpType(d: TypeDesc): string {
  switch (d.kind) {
    case 'string':
      return 'string';
    case 'number':
      return d.int ? 'int' : 'double';
    case 'boolean':
      return 'bool';
    case 'null':
      return 'object?';
    case 'array':
      return `List<${csharpType(d.item)}>`;
    case 'object':
      return d.name;
  }
}

function renderCSharp(objects: ObjectDef[]): string {
  const classes = objects.map((o) => {
    const fields = o.fields
      .map((f) => `    public ${csharpType(f.desc)} ${toPascalCase(f.key)} { get; set; }`)
      .join('\n');
    return `public class ${o.name}\n{\n${fields}\n}`;
  });
  return `using System.Collections.Generic;\n\n${classes.join('\n\n')}`;
}

function dartType(d: TypeDesc): string {
  switch (d.kind) {
    case 'string':
      return 'String';
    case 'number':
      return d.int ? 'int' : 'double';
    case 'boolean':
      return 'bool';
    case 'null':
      return 'Null';
    case 'array':
      return `List<${dartType(d.item)}>`;
    case 'object':
      return d.name;
  }
}

function dartFromJsonExpr(key: string, desc: TypeDesc): string {
  if (desc.kind === 'null') return `json['${key}']`;
  if (desc.kind === 'array') {
    if (desc.item.kind === 'object') {
      return `(json['${key}'] as List<dynamic>).map((e) => ${desc.item.name}.fromJson(e as Map<String, dynamic>)).toList()`;
    }
    return `(json['${key}'] as List<dynamic>).cast<${dartType(desc.item)}>()`;
  }
  if (desc.kind === 'object') {
    return `${desc.name}.fromJson(json['${key}'] as Map<String, dynamic>)`;
  }
  return `json['${key}'] as ${dartType(desc)}`;
}

function renderDart(objects: ObjectDef[]): string {
  return objects
    .map((o) => {
      const fieldName = (key: string) => toCamelCase(key);
      const params = o.fields
        .map((f) => `    ${f.desc.kind === 'null' ? 'this.' : 'required this.'}${fieldName(f.key)}`)
        .join(',\n');
      const fromJson = o.fields
        .map((f) => `      ${fieldName(f.key)}: ${dartFromJsonExpr(f.key, f.desc)},`)
        .join('\n');
      const toJson = o.fields
        .map((f) => `      '${f.key}': ${fieldName(f.key)},`)
        .join('\n');
      return `class ${o.name} {\n${o.fields
        .map((f) => `  ${dartType(f.desc)} ${fieldName(f.key)};`)
        .join('\n')}\n\n  ${o.name}({\n${params}\n  });\n\n  factory ${o.name}.fromJson(Map<String, dynamic> json) => ${o.name}(\n${fromJson}\n  );\n\n  Map<String, dynamic> toJson() => {\n${toJson}\n  };\n}`;
    })
    .join('\n\n');
}

function goType(d: TypeDesc): string {
  switch (d.kind) {
    case 'string':
      return 'string';
    case 'number':
      return d.int ? 'int' : 'float64';
    case 'boolean':
      return 'bool';
    case 'null':
      return 'interface{}';
    case 'array':
      return `[]${goType(d.item)}`;
    case 'object':
      return d.name;
  }
}

function renderGo(objects: ObjectDef[]): string {
  return objects
    .map((o) => {
      const fields = o.fields
        .map((f) => `\t${toPascalCase(f.key)} ${goType(f.desc)} \`json:"${f.key}"\``)
        .join('\n');
      return `type ${o.name} struct {\n${fields}\n}`;
    })
    .join('\n\n');
}

function javaType(d: TypeDesc): string {
  switch (d.kind) {
    case 'string':
      return 'String';
    case 'number':
      return d.int ? 'int' : 'double';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'Object';
    case 'array':
      return `List<${javaType(d.item)}>`;
    case 'object':
      return d.name;
  }
}

function renderJava(objects: ObjectDef[]): string {
  const classes = objects.map((o) => {
    const fields = o.fields
      .map((f) => `    public ${javaType(f.desc)} ${toCamelCase(f.key)};`)
      .join('\n');
    return `public class ${o.name} {\n${fields}\n}`;
  });
  return `import java.util.List;\n\n${classes.join('\n\n')}`;
}

function kotlinType(d: TypeDesc): string {
  switch (d.kind) {
    case 'string':
      return 'String';
    case 'number':
      return d.int ? 'Int' : 'Double';
    case 'boolean':
      return 'Boolean';
    case 'null':
      return 'Any?';
    case 'array':
      return `List<${kotlinType(d.item)}>`;
    case 'object':
      return d.name;
  }
}

function renderKotlin(objects: ObjectDef[]): string {
  return objects
    .map((o) => {
      const fields = o.fields
        .map((f) => `    val ${toCamelCase(f.key)}: ${kotlinType(f.desc)}`)
        .join(',\n');
      return `data class ${o.name}(\n${fields}\n)`;
    })
    .join('\n\n');
}

function pythonType(d: TypeDesc): string {
  switch (d.kind) {
    case 'string':
      return 'str';
    case 'number':
      return d.int ? 'int' : 'float';
    case 'boolean':
      return 'bool';
    case 'null':
      return 'None';
    case 'array':
      return `List[${pythonType(d.item)}]`;
    case 'object':
      return `'${d.name}'`;
  }
}

function renderPython(objects: ObjectDef[]): string {
  const classes = objects.map((o) => {
    const fields = o.fields.map((f) => `    ${toCamelCase(f.key)}: ${pythonType(f.desc)}`).join('\n');
    return `@dataclass\nclass ${o.name}:\n${fields}`;
  });
  return `from dataclasses import dataclass\nfrom typing import List\n\n${classes.join('\n\n')}`;
}

/* --------------------------------- public --------------------------------- */

/**
 * Generate type definitions from a parsed JSON body. Returns null when the
 * body is not JSON-object data (e.g. plain text, a bare primitive, or empty).
 */
export function generateTypes(data: unknown, language: CodegenLanguage): string | null {
  let value = data;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (value === null || value === undefined || typeof value !== 'object') return null;

  const registry: ObjectDef[] = [];
  const root = inferType(value, [], registry);
  if (root.kind !== 'object' && root.kind !== 'array') return null;
  if (registry.length === 0) return null;

  switch (language) {
    case 'typescript':
      return renderTypeScript(registry);
    case 'csharp':
      return renderCSharp(registry);
    case 'dart':
      return renderDart(registry);
    case 'go':
      return renderGo(registry);
    case 'java':
      return renderJava(registry);
    case 'kotlin':
      return renderKotlin(registry);
    case 'python':
      return renderPython(registry);
  }
}
