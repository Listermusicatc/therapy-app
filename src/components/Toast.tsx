import React from 'react';
import styles from '../styles/Toast.module.scss';
import { useToast } from '../context/ToastContext';

const Toasts = () => {
  const { toasts, remove } = useToast();
  return (
    <div className={styles.toastContainer}>
      {toasts.map((t) => (
        <div key={t.id} className={`${styles.toast} ${styles[t.type || 'info']}`}>
          <div>{t.message}</div>
          <button onClick={() => remove(t.id)} className={styles.closeBtn}>✕</button>
        </div>
      ))}
    </div>
  );
};

export default Toasts;
