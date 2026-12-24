import { useState } from 'react'
import { Badge, Button, Card, DataTable, EmptyState, Modal, Tabs } from '../../components/ui/index.js'

// Trang thử nội bộ các linh kiện components/ui (/ui-kit, giáo viên / admin, KHÔNG gắn thanh bên). Dữ liệu giả, không gọi CSDL.
const ROWS = [
  { id: 'a', name: 'C2-1-Học sinh A', score: 8.5, state: 'Đã chấm' },
  { id: 'b', name: 'C2-1-Học sinh B', score: null, state: 'Chờ chấm' },
]

export default function UiKit() {
  const [tab, setTab] = useState('card')
  const [open, setOpen] = useState(false)
  return (
    <div className="td-shell td-kit">
      <h1>Linh kiện giao diện giáo viên (thử)</h1>
      <Tabs
        tabs={[
          { id: 'card', label: 'Thẻ & nút' },
          { id: 'table', label: 'Bảng', count: ROWS.length },
          { id: 'empty', label: 'Rỗng' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'card' && (
        <Card
          title="Thẻ mẫu"
          actions={
            <Button variant="primary" onClick={() => setOpen(true)}>
              Mở hộp thoại
            </Button>
          }
        >
          <p>
            <Button>Mặc định</Button> <Button variant="primary">Chính</Button> <Button variant="ghost">Nhẹ</Button>{' '}
            <Button variant="danger">Xóa</Button> <Button disabled>Tắt</Button>
          </p>
          <p>
            <Badge>Trung tính</Badge> <Badge tone="positive">Đã chấm</Badge> <Badge tone="warning">Chờ chấm</Badge>{' '}
            <Badge tone="danger">Quá hạn</Badge> <Badge tone="info">Thông tin</Badge>
          </p>
        </Card>
      )}
      {tab === 'table' && (
        <DataTable
          caption="Bảng mẫu"
          rows={ROWS}
          rowKey={(r) => r.id}
          onRowClick={() => setOpen(true)}
          columns={[
            { key: 'name', header: 'Học sinh' },
            { key: 'score', header: 'Điểm', align: 'right', render: (r) => r.score ?? '—' },
            { key: 'state', header: 'Trạng thái', render: (r) => <Badge tone={r.score == null ? 'warning' : 'positive'}>{r.state}</Badge> },
          ]}
        />
      )}
      {tab === 'empty' && <EmptyState title="Chưa có bài nào" hint="Bấm Giao bài để bắt đầu." action={<Button variant="primary">Giao bài</Button>} />}
      <Modal open={open} title="Hộp thoại mẫu" onClose={() => setOpen(false)} footer={<Button onClick={() => setOpen(false)}>Đóng</Button>}>
        <p>Esc hoặc bấm nền để đóng.</p>
      </Modal>
    </div>
  )
}
