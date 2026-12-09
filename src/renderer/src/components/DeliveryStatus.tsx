import './deliveryStatus.css';

/** This animation describes the delivery service, never an employee's AI work. */
export function DeliveryStatus({ paused, pending = false }: { paused: boolean | null; pending?: boolean }) {
  const state = pending ? 'updating' : paused === null ? 'unknown' : paused ? 'paused' : 'running';
  const label = pending ? 'Updating…' : paused === null ? 'Checking delivery…' : paused ? 'Auto: paused' : 'Auto: running';
  return <span className="office-delivery-status" data-delivery-state={state} aria-label={paused === null ? label : `Automatic task and report delivery ${paused ? 'paused' : 'running'}`}>
    <span className="office-delivery-signal" aria-hidden="true">{state === 'paused' ? 'Ⅱ' : state === 'running' ? <><i /><i /><i /></> : '·'}</span>
    <span>{label}</span>
  </span>;
}
