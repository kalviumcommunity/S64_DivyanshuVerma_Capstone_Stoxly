import { useEffect, useRef } from 'react';
import './Dialog.css';

/** A slip of paper over the page. Escape, the cancel button and a click beside it all call onClose. */
export default function Dialog({ title, cancel = 'Cancel', onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal(); }, []);
  const close = () => dialog.current.close();
  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="dialog-title" onClose={onClose} onMouseDown={(event) => event.target === dialog.current && close()}>
      <div>
        <h2 id="dialog-title">{title}</h2>
        {children}
        <button type="button" className="link" onClick={close}>{cancel}</button>
      </div>
    </dialog>
  );
}
