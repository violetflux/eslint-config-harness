import type { Rule } from 'eslint'

/** 仅过滤 TanStack Virtual 的 useVirtualizer 兼容性提示 */
export function withVirtualizer(upstream: Rule.RuleModule): Rule.RuleModule {
  return {
    ...upstream,
    create(context) {
      const adaptedContext = Object.create(context) as Rule.RuleContext

      Object.defineProperty(adaptedContext, 'report', {
        value(problem: Rule.ReportDescriptor) {
          // 上游没有按库区分的 messageId。只匹配诊断标记行，避免命中相邻源码。
          if (
            'message' in problem
            && /^\s*\|\s*\^+ TanStack Virtual's `useVirtualizer\(\)` API /m.test(problem.message)
          ) {
            return
          }

          context.report(problem)
        },
      })

      return upstream.create(adaptedContext)
    },
  }
}
