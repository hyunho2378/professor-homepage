import { useEffect, useState } from 'react';
import { Panel } from './Page.jsx';
import { useToast } from './ui.jsx';

export default function SmartleadArchive() {
  const [ready, setReady] = useState(false); const toast = useToast();
  useEffect(() => {
    const root = document.documentElement;
    const check = () => setReady(root.getAttribute('data-smartlead-archive-ready') === 'true');
    check(); const observer = new MutationObserver(check);
    observer.observe(root, { attributes: true, attributeFilter: ['data-smartlead-archive-ready'] });
    return () => observer.disconnect();
  }, []);
  return (
    <Panel title="스마트리드 자료 받기">
      <div className="row">
        <button className="btn btn-primary" data-smartlead-archive-start onClick={() => {
          if (!ready) toast('자료 받기 프로그램을 설치한 뒤 이 화면을 다시 열어 주세요.', true);
        }}>담당 강좌 전체 받기</button>
        <a className="btn btn-text" href="/downloads/smartlead-archive.zip" download>프로그램 받기</a>
      </div>
    </Panel>
  );
}
