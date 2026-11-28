import { BackupBanner } from '../components/BackupBanner.jsx';

export function Home() {
  return (
    <main className="screen">
      <header className="screen-header">
        <h1 className="screen-title">Acasă</h1>
      </header>
      <BackupBanner />
      <p className="empty">În lucru.</p>
    </main>
  );
}
