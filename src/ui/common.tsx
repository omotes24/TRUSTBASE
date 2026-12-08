import { useId, type ReactNode } from 'react';
import type { CheckStatus, Verdict } from '../domain/approval';
import { VERDICT_NAME } from '../domain/approval';
import { convert, formatMoney, type MoneyFormatOptions } from '../domain/money';
import type { Currency } from '../domain/types';
import { useApp } from '../state/store';

/** 表示通貨での書き方 */
export function useDisplay() {
  const { state, data } = useApp();
  const dc = state.displayCurrency;
  return {
    currency: dc,
    /** 円の額を表示通貨で */
    jpy: (amountJPY: number, opts?: MoneyFormatOptions) => formatMoney(convert(amountJPY, 'JPY', dc, data.fx), dc, opts),
    /** 現地通貨の額を表示通貨で */
    local: (amount: number, currency: Currency, opts?: MoneyFormatOptions) =>
      formatMoney(convert(amount, currency, dc, data.fx), dc, opts),
  };
}

/** 問い（左）と答え（右）。答えを先に、根拠をその下に置く */
export function QA({ question, children, id }: { question: string; children: ReactNode; id?: string }) {
  const hid = useId();
  return (
    <section className="qa" id={id} aria-labelledby={hid}>
      <h2 className="qa__q" id={hid}>
        {question}
      </h2>
      <div className="qa__a">{children}</div>
    </section>
  );
}

export function PageHead({ title, answer, children }: { title: string; answer: ReactNode; children?: ReactNode }) {
  return (
    <header className="pagehead">
      <h1 className="pagehead__title">{title}</h1>
      <p className="answer">{answer}</p>
      {children}
    </header>
  );
}

export function Section({ title, note, children, id }: { title: string; note?: ReactNode; children: ReactNode; id?: string }) {
  const hid = useId();
  return (
    <section className="section" id={id} aria-labelledby={hid}>
      <div className="section__head">
        <h2 className="section__title" id={hid}>
          {title}
        </h2>
        {note ? <p className="section__note">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

// ── 判定の印 ───────────────────────────────

/** ○ 承認してよい／△ 条件付き／角印（投資委員会など、組織で決めるもの） */
export function VerdictMark({ verdict, size = 18 }: { verdict: Verdict; size?: number }) {
  const { data } = useApp();
  if (verdict === 'ok') {
    return (
      <svg className="mark mark--navy" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="7" fill="none" strokeWidth="2" />
      </svg>
    );
  }
  if (verdict === 'conditional') {
    return (
      <svg className="mark mark--navy" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
        <path d="M10 3.2 L17.4 16.2 H2.6 Z" fill="none" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }
  return <SquareSeal size={size} text={data.policy.escalationSeal} />;
}

export function Verdict({ verdict, label }: { verdict: Verdict; label?: string }) {
  return (
    <span className={`verdict verdict--${verdict}`}>
      <VerdictMark verdict={verdict} />
      <span>{label ?? VERDICT_NAME[verdict]}</span>
    </span>
  );
}

/** 点検の印：○ 問題なし／△ 条件つき／× 問題あり */
export function CheckMark({ status }: { status: CheckStatus }) {
  const label = status === 'ok' ? '問題なし' : status === 'warn' ? '条件つき' : '問題あり';
  return (
    <span className={`checkmark checkmark--${status}`} role="img" aria-label={label}>
      {status === 'ok' ? (
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="7" fill="none" strokeWidth="2" />
        </svg>
      ) : status === 'warn' ? (
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 3.2 L17.4 16.2 H2.6 Z" fill="none" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M4.5 4.5 L15.5 15.5 M15.5 4.5 L4.5 15.5" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}

/** 印と文を1行に並べる（表の中など） */
export function Marked({ status, children }: { status: CheckStatus; children: ReactNode }) {
  return (
    <span className="marked">
      <CheckMark status={status} />
      <span>{children}</span>
    </span>
  );
}

/** 角印：組織で決める（投資委員会など）ことを表す印 */
export function SquareSeal({ size = 18, text }: { size?: number; text: string }) {
  return (
    <svg className="mark mark--red" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <rect x="2" y="2" width="16" height="16" rx="1.5" fill="none" strokeWidth="1.6" />
      <text x="10" y="14.2" textAnchor="middle" fontSize="11" fontWeight="600">
        {text}
      </text>
    </svg>
  );
}

/** データ印（日付印）：上に役割、中に日付、下に名前。決裁の印として使う */
export function DateSeal({
  role,
  date,
  name,
  size = 64,
  faint = false,
  stamped = false,
}: {
  role: string;
  date: string;
  name: string;
  size?: number;
  faint?: boolean;
  stamped?: boolean;
}) {
  const d = new Date(date);
  const yymmdd = Number.isNaN(d.getTime())
    ? date
    : `${String(d.getFullYear()).slice(2)}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  return (
    <svg
      className={`dateseal${faint ? ' dateseal--faint' : ''}${stamped ? ' dateseal--stamped' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`${role} ${name} ${yymmdd}`}
    >
      <circle cx="32" cy="32" r="29" fill="none" strokeWidth="2.4" />
      <line x1="4.2" y1="24" x2="59.8" y2="24" strokeWidth="1.4" />
      <line x1="4.2" y1="40" x2="59.8" y2="40" strokeWidth="1.4" />
      <text x="32" y="19.5" textAnchor="middle" fontSize="10">
        {role}
      </text>
      <text x="32" y="35.6" textAnchor="middle" fontSize="10" className="dateseal__date">
        {yymmdd}
      </text>
      <text x="32" y="53" textAnchor="middle" fontSize="11">
        {name}
      </text>
    </svg>
  );
}

// ── 操作の部品 ───────────────────────────────

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
}) {
  const id = useId();
  return (
    <div className="segmented">
      <span className={hideLabel ? 'visually-hidden' : 'segmented__label'} id={id}>
        {label}
      </span>
      <div className="segmented__group" role="radiogroup" aria-labelledby={id}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className="segmented__option"
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

/** 地の文の中の、強調したい不足など */
export function Alert({ children }: { children: ReactNode }) {
  return <span className="alert">{children}</span>;
}

export function Money({ amount, currency }: { amount: number; currency: Currency }) {
  return <span className="num">{formatMoney(amount, currency)}</span>;
}
