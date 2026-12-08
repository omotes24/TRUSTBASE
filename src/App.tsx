import { PERSONA } from './data/dataset';
import { loanState, primaryLoan } from './domain/collateral';
import { formatDate, formatTime } from './domain/dates';
import { CURRENCY_SHORT } from './domain/labels';
import { CURRENCIES, type Currency } from './domain/types';
import { ApprovalDetail, ApprovalList } from './pages/Approvals';
import { Assets } from './pages/Assets';
import { CashFlowPage } from './pages/CashFlow';
import { Collateral } from './pages/Collateral';
import { DataSources } from './pages/DataSources';
import { Home } from './pages/Home';
import { Portfolio } from './pages/Portfolio';
import { href, useRoute } from './state/router';
import { AppProvider, openRequests, useApp } from './state/store';
import { Segmented } from './ui/common';

const NAV: { path: string; label: string }[] = [
  { path: '', label: 'ホーム' },
  { path: 'collateral', label: '担保' },
  { path: 'assets', label: '全資産' },
  { path: 'portfolio', label: '内訳' },
  { path: 'cashflow', label: '資金繰り' },
  { path: 'approvals', label: '承認' },
  { path: 'data', label: 'データの出どころ' },
];

function Shell() {
  const route = useRoute();
  const { state, data, dispatch } = useApp();
  const section = route[0] ?? '';
  const openCount = openRequests(data, state.decisions).length;
  const loan = primaryLoan(data);
  const callOpen = loan ? loanState(data, state.decisions, loan).status !== 'ok' : false;

  let page;
  switch (section) {
    case '':
      page = <Home />;
      break;
    case 'collateral':
      page = <Collateral />;
      break;
    case 'assets':
      page = <Assets />;
      break;
    case 'portfolio':
      page = <Portfolio />;
      break;
    case 'cashflow':
      page = <CashFlowPage />;
      break;
    case 'approvals':
      page = route[1] ? <ApprovalDetail id={route[1]} /> : <ApprovalList />;
      break;
    case 'data':
      page = <DataSources />;
      break;
    default:
      page = (
        <main className="page" id="main" tabIndex={-1}>
          <h1 className="pagehead__title">この画面はありません</h1>
          <p>
            <a href={href()}>ホームに戻る</a>
          </p>
        </main>
      );
  }

  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        本文へ移動
      </a>
      <header className="top">
        <div className="top__bar">
          <a className="brand" href={href()} aria-label="TRUSTBASE ホーム">
            <svg className="brand__mark" width="22" height="22" viewBox="0 0 32 32" aria-hidden="true">
              <circle cx="16" cy="16" r="13" fill="none" strokeWidth="3" />
              <path d="M4.6 12h22.8M4.6 20h22.8" strokeWidth="2" />
            </svg>
            TRUSTBASE
          </a>
          <span className="top__org">{PERSONA.office}</span>
          <span className="top__asof">
            {formatDate(data.asOf, { year: true })} {formatTime(data.asOfTime)}（東京）時点
          </span>
          <div className="top__right">
            <Segmented<Currency>
              label="表示通貨"
              value={state.displayCurrency}
              onChange={(c) => dispatch({ type: 'currency', currency: c })}
              options={CURRENCIES.map((c) => ({ value: c, label: CURRENCY_SHORT[c] }))}
            />
            <span className="top__user">
              {PERSONA.name}（{PERSONA.role}）
            </span>
          </div>
        </div>
        <nav className="nav" aria-label="画面">
          <ul>
            {NAV.map((n) => {
              const active = section === n.path;
              return (
                <li key={n.path}>
                  <a href={href(...(n.path ? [n.path] : []))} aria-current={active ? 'page' : undefined}>
                    {n.label}
                    {n.path === 'approvals' && openCount > 0 ? <span className="nav__count">{openCount}</span> : null}
                    {n.path === 'collateral' && callOpen ? (
                      <span className="nav__dot" role="img" aria-label="追加担保の要求あり" />
                    ) : null}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>
      {page}
      <footer className="foot">
        <p>
          デモ用の架空のデータです（{formatDate(data.asOf, { year: true, weekday: false })} {formatTime(data.asOfTime)}（東京）時点、想定の為替レート）。実在の人物・企業・金融機関とは関係ありません。
        </p>
      </footer>
    </>
  );
}

export function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
