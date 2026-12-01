import { Link } from 'react-router-dom';
import { PageHead, PageBody, Panel } from '../components/Page.jsx';
export default function NotFound() {
  return (
    <div className="page-fade">
      <PageHead title="찾는 화면이 없습니다." />
      <PageBody><Panel><p className="t-body soft">주소가 바뀌었거나 삭제된 화면입니다.</p><div><Link to="/" className="btn btn-primary">소개로 이동</Link></div></Panel></PageBody>
    </div>
  );
}
