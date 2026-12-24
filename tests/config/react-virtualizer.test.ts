import { Linter } from 'eslint'
import { describe, expect, test } from 'vitest'
import { createReactConfig } from '../../src/config/integrations.js'

/** 通过实际 React 集成检查编译器兼容性和 Hook 调用规则 */
async function lint(source: string) {
  const config = await createReactConfig(true)

  return new Linter().verify(source, [config])
}

describe('useVirtualizer integration', () => {
  test('忽略 useVirtualizer 的兼容性提示，支持别名与命名空间导入', async () => {
    expect(await lint(`
      import { useVirtualizer, useVirtualizer as useRows } from '@tanstack/react-virtual'
      import * as virtual from '@tanstack/react-virtual'
      function useList(options) { return useVirtualizer(options) }
      function useAlias(options) { return useRows(options) }
      function useNamespace(options) { return virtual.useVirtualizer(options) }
    `)).toEqual([])
  })

  test('保留同一文件中其他库的兼容性诊断', async () => {
    const messages = await lint(`
      import { useVirtualizer } from '@tanstack/react-virtual'
      import { useReactTable } from '@tanstack/react-table'
      import { useForm } from 'react-hook-form'
      function useRows(options) { return useVirtualizer(options) }
      function useTable(options) { return useReactTable(options) }
      function useName() {
        const { watch } = useForm()
        return watch('name')
      }
    `)

    expect(messages).toMatchObject([
      { ruleId: 'react-hooks/incompatible-library', message: expect.stringContaining('TanStack Table') },
      { ruleId: 'react-hooks/incompatible-library', message: expect.stringContaining('React Hook Form') },
    ])
  })

  test('继续拒绝条件调用 useVirtualizer', async () => {
    const messages = await lint(`
      import { useVirtualizer } from '@tanstack/react-virtual'
      function useRows(options) {
        if (options) return useVirtualizer(options)
      }
    `)

    expect(messages).toMatchObject([{ ruleId: 'react-hooks/rules-of-hooks' }])
  })
})
