import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { ESLint } from 'eslint'
import { expect, test, vi } from 'vitest'
import { harness } from '../../src/index.js'

test('按最近的包和 NestJS 构建器应用类型导入规则', async () => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'harness-nest-boundaries-'))
  const cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(cwd)
  const packages = {
    '.': { type: 'commonjs', devDependencies: { '@nestjs/common': '*' } },
    'packages/client': {},
    'packages/server': { type: 'module', dependencies: { '@nestjs/common': '*' } },
    'packages/server/contracts': {},
    'packages/client/worker': { type: 'module', devDependencies: { '@nestjs/common': '*' } },
    'packages/server-extra': {},
    'packages/commonjs-swc': { type: 'commonjs', dependencies: { '@nestjs/common': '*' } },
    'packages/esm-webpack': { type: 'module', dependencies: { '@nestjs/common': '*' } },
    'packages/drizzle': { type: 'module', dependencies: { '@nestjs/common': '*' } },
    'packages/default-builder': { type: 'module', dependencies: { '@nestjs/common': '*' } },
  }

  try {
    for (const [directory, manifest] of Object.entries(packages)) {
      mkdirSync(path.join(cwd, directory), { recursive: true })
      writeFileSync(path.join(cwd, directory, 'package.json'), JSON.stringify(manifest))
    }
    for (const [file, builder] of [
      ['nest-cli.json', 'webpack'],
      ['packages/server/nest-cli.json', 'rspack'],
      ['packages/client/worker/.nest-cli.json', { type: 'swc' }],
      ['packages/commonjs-swc/nest-cli.json', 'swc'],
      ['packages/esm-webpack/nest-cli.json', 'webpack'],
    ] as const) {
      writeFileSync(path.join(cwd, file), JSON.stringify({ compilerOptions: { builder } }))
    }

    writeFileSync(path.join(cwd, 'tsconfig.base.json'), JSON.stringify({
      compilerOptions: { verbatimModuleSyntax: true },
    }))
    for (const directory of ['packages/drizzle', 'packages/server']) {
      writeFileSync(path.join(cwd, directory, 'tsconfig.json'), JSON.stringify({
        extends: '../../tsconfig.base.json',
      }))
    }
    mkdirSync(path.join(cwd, 'packages/drizzle/tests'))
    writeFileSync(path.join(cwd, 'packages/drizzle/tests/tsconfig.json'), JSON.stringify({
      extends: '../tsconfig.json',
      compilerOptions: { verbatimModuleSyntax: false },
    }))

    const eslint = new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: await harness({ kerros: false, react: false, tailwind: false }),
    })

    for (const [file, preference] of [
      ['tests/root.ts', 'no-type-imports'],
      ['packages/client/src/index.ts', 'type-imports'],
      ['packages/server/src/index.ts', 'off'],
      ['packages/server/contracts/index.ts', 'type-imports'],
      ['packages/client/worker/src/index.ts', 'off'],
      ['packages/server-extra/index.ts', 'type-imports'],
      ['packages/commonjs-swc/index.ts', 'no-type-imports'],
      ['packages/esm-webpack/index.ts', 'no-type-imports'],
      ['packages/drizzle/index.ts', 'type-imports'],
      ['packages/drizzle/tests/index.ts', 'no-type-imports'],
      ['packages/default-builder/index.ts', 'no-type-imports'],
    ] as const) {
      const config = await eslint.calculateConfigForFile(path.join(cwd, file))

      const [severity, options] = config.rules['ts/consistent-type-imports']

      expect(severity, file).toBe(preference === 'off' ? 0 : 2)
      if (preference !== 'off')
        expect(options, file).toMatchObject({ prefer: preference })

      const [result] = await eslint.lintText(
        `import { Value } from './value'\nimport type { Other } from './other'\nexport type Result = Value | Other\n`,
        { filePath: path.join(cwd, file) },
      )
      const typeImportErrors = result!.messages.filter(message => message.ruleId === 'ts/consistent-type-imports')

      const expectedLines = {
        'no-type-imports': [2],
        'off': [],
        'type-imports': [1],
      }

      expect(typeImportErrors.map(message => message.line), file).toEqual(expectedLines[preference])
    }
  }
  finally {
    cwdSpy.mockRestore()
    rmSync(cwd, { force: true, recursive: true })
  }
})
