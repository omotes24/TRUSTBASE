import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { DATASET, NEXT_COMMITTEE } from '../data/dataset';
import { assumeCures, evaluateRequest, type Evaluation } from '../domain/approval';
import { addDays, endOfNextMonth } from '../domain/dates';
import { isOpen, statusOf, type Decisions, type Scenario } from '../domain/forecast';
import type { ApprovalRequest, CashFlow, Currency, Dataset, Decision } from '../domain/types';

export type Horizon = 'month' | 'd90';

export interface UiScenario {
  horizon: Horizon;
  includePending: boolean;
  conservative: boolean;
  callStress: boolean;
  inflowDelay: boolean;
  extra: CashFlow[];
}

export interface LogEntry {
  at: string;
  requestId: string;
  action: string;
  note?: string;
}

export interface AppState {
  displayCurrency: Currency;
  decisions: Decisions;
  log: LogEntry[];
  scenario: UiScenario;
}

type Action =
  | { type: 'currency'; currency: Currency }
  | { type: 'decide'; requestId: string; decision: Decision; action: string }
  | { type: 'undo'; requestId: string }
  | { type: 'scenario'; patch: Partial<UiScenario> }
  | { type: 'addExtra'; flow: CashFlow }
  | { type: 'removeExtra'; id: string }
  | { type: 'reset' };

export const DEFAULT_SCENARIO: UiScenario = {
  horizon: 'month',
  includePending: false,
  conservative: true,
  callStress: false,
  inflowDelay: false,
  extra: [],
};

const INITIAL: AppState = {
  displayCurrency: 'JPY',
  decisions: {},
  log: [],
  scenario: DEFAULT_SCENARIO,
};

// 利用者を変えたので、前の版（アナン）の決裁が残らないようにキーを変える
const STORAGE_KEY = 'trustbase:v2-hayase';

function load(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...INITIAL,
      ...parsed,
      scenario: { ...DEFAULT_SCENARIO, ...(parsed.scenario ?? {}) },
    };
  } catch {
    return INITIAL;
  }
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'currency':
      return { ...state, displayCurrency: action.currency };
    case 'decide':
      return {
        ...state,
        decisions: { ...state.decisions, [action.requestId]: action.decision },
        log: [
          { at: action.decision.at ?? new Date().toISOString(), requestId: action.requestId, action: action.action, note: action.decision.comment },
          ...state.log,
        ],
      };
    case 'undo': {
      const decisions = { ...state.decisions };
      delete decisions[action.requestId];
      return {
        ...state,
        decisions,
        log: [{ at: new Date().toISOString(), requestId: action.requestId, action: '決裁を取り消し' }, ...state.log],
      };
    }
    case 'scenario':
      return { ...state, scenario: { ...state.scenario, ...action.patch } };
    case 'addExtra':
      return { ...state, scenario: { ...state.scenario, extra: [...state.scenario.extra, action.flow] } };
    case 'removeExtra':
      return { ...state, scenario: { ...state.scenario, extra: state.scenario.extra.filter((f) => f.id !== action.id) } };
    case 'reset':
      return INITIAL;
  }
}

interface Ctx {
  state: AppState;
  dispatch: (a: Action) => void;
  data: Dataset;
  evaluations: Map<string, Evaluation>;
  /** まだ決裁していない銀行への返済を、手当てとあわせて実行する前提にした決裁 */
  planned: Decisions;
  assumedCures: ApprovalRequest[];
}

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // 保存できない環境（プライベートブラウズなど）でも、画面はそのまま使える
    }
  }, [state]);

  const evaluations = useMemo(() => {
    const map = new Map<string, Evaluation>();
    for (const r of DATASET.requests) map.set(r.id, evaluateRequest(DATASET, state.decisions, r, NEXT_COMMITTEE));
    return map;
  }, [state.decisions]);

  const assumption = useMemo(() => assumeCures(DATASET, state.decisions), [state.decisions]);

  const value = useMemo(
    () => ({ state, dispatch, data: DATASET, evaluations, planned: assumption.decisions, assumedCures: assumption.assumed }),
    [state, evaluations, assumption],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('AppProvider がありません');
  return ctx;
}

export function horizonEnd(data: Dataset, h: Horizon): string {
  return h === 'month' ? endOfNextMonth(data.asOf) : addDays(data.asOf, 90);
}

export function toScenario(data: Dataset, ui: UiScenario): Scenario {
  return { ...ui, horizonEnd: horizonEnd(data, ui.horizon) };
}

/** ホームで使う、いつも同じ見方（保守的、想定なし。銀行への返済はいつも数える） */
export function standardScenario(data: Dataset, includePending: boolean, horizon: Horizon = 'month'): Scenario {
  return { ...DEFAULT_SCENARIO, includePending, horizonEnd: horizonEnd(data, horizon) };
}

export function openRequests(data: Dataset, decisions: Decisions) {
  return data.requests.filter((r) => isOpen(statusOf(decisions, r.id)));
}
