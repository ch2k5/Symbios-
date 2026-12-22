import { Component, type ReactNode } from 'react'

/** Last resort: a fault while drawing a page never leaves a blank screen. */
export class Crash extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    // Both languages: the fault may be in the translation layer itself.
    return (
      <main className="start gate">
        <div className="start-top" />
        <div className="start-body">
          <div className="stack plate">
            <h1>La page n’a pas pu s’afficher</h1>
            <p>Vos saisies sont conservées sur cet appareil. Rechargez la page.</p>
            <p lang="ar" dir="rtl">
              تعذّر عرض الصفحة. إدخالاتك محفوظة في هذا الجهاز. أعد تحميل الصفحة.
            </p>
            <div>
              <button type="button" className="btn primary" onClick={() => location.assign('/')}>
                Recharger / إعادة التحميل
              </button>
            </div>
          </div>
        </div>
      </main>
    )
  }
}
