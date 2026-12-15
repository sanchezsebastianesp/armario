import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CircleAlert, CircleCheck, Info, X, type LucideIcon } from 'lucide-react';
import { Button } from './Button';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Toast.module.css';

type Kind = 'ok' | 'error' | 'info';
type Item = { id: number; kind: Kind; text: string };
type Api = {
  ok: (text: string) => void;
  error: (text: string) => void;
  info: (text: string) => void;
};

const ICONS: Record<Kind, LucideIcon> = { ok: CircleCheck, error: CircleAlert, info: Info };
const DURATION_MS = 4000;
const MAX_VISIBLE = 3;

const ToastContext = createContext<Api | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Set<number>());

  useEffect(() => {
    const active = timers.current;
    return () => {
      active.forEach((t) => window.clearTimeout(t));
      active.clear();
    };
  }, []);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (kind: Kind, text: string) => {
      const id = nextId.current++;
      setItems((prev) => [...prev, { id, kind, text }].slice(-MAX_VISIBLE));
      // Los errores se quedan hasta que se cierran (WCAG 2.2.1); el resto se va solo.
      if (kind === 'error') return;
      const timer = window.setTimeout(() => {
        timers.current.delete(timer);
        dismiss(id);
      }, DURATION_MS);
      timers.current.add(timer);
    },
    [dismiss],
  );

  const api = useMemo<Api>(
    () => ({
      ok: (text) => push('ok', text),
      error: (text) => push('error', text),
      info: (text) => push('info', text),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.region} role="status" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={cx(styles.toast, styles[item.kind])}>
            <span className={styles.icon}>
              <Icon icon={ICONS[item.kind]} />
            </span>
            <span className={styles.text}>{item.text}</span>
            {item.kind === 'error' && (
              <Button variant="ghost" icon={X} onClick={() => dismiss(item.id)}>
                Cerrar
              </Button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): Api {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast necesita estar dentro de ToastProvider');
  return api;
}
