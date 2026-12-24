import { classText } from './quickSearch'

function csvCell(value: string | number | null | undefined) {
  const s = value === null || value === undefined ? '' : String(value)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function downloadExcelCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
) {
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))]
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export interface ParentReportData {
  schoolName?: string
  teacherName: string
  studentName: string
  studentCode: string
  className: string
  average: string
  completionText: string
  teacherNote: string
  items: { title: string; kind: string; date: string; score: string }[]
}

export function downloadParentReportPng(info: ParentReportData) {
  const W = 960
  const rows = info.items.slice(0, 8)
  const H = 640 + rows.length * 56
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.fillStyle = '#fffdf7'
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = '#d7e2d5'
  ctx.lineWidth = 4
  ctx.strokeRect(20, 20, W - 40, H - 40)

  ctx.fillStyle = '#1c4b38'
  ctx.fillRect(20, 20, W - 40, 146)

  ctx.fillStyle = '#fffefa'
  ctx.beginPath()
  ctx.arc(88, 93, 40, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#133628'
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('DA', 88, 102)

  ctx.textAlign = 'left'
  ctx.fillStyle = '#d8f6ea'
  ctx.font = '600 18px "Segoe UI", Arial, sans-serif'
  ctx.fillText(info.schoolName || 'TRUNG TÂM STUDY WITH DUY ANH · BÁO CÁO KẾT QUẢ HỌC TẬP', 148, 66)

  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif'
  ctx.fillText('PHIẾU BÁO ĐIỂM CÁ NHÂN', 148, 110)

  ctx.fillStyle = '#e8f7f0'
  ctx.font = '500 17px "Segoe UI", Arial, sans-serif'
  ctx.fillText(`Phụ trách: ${info.teacherName} · Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`, 148, 142)

  ctx.fillStyle = '#f5f9f4'
  ctx.fillRect(48, 190, W - 96, 134)
  ctx.strokeStyle = '#d2e5d7'
  ctx.lineWidth = 2
  ctx.strokeRect(48, 190, W - 96, 134)

  ctx.fillStyle = '#57675f'
  ctx.font = '600 16px "Segoe UI", Arial, sans-serif'
  ctx.fillText('HỌC SINH', 72, 224)
  ctx.fillText('LỚP HỌC', 430, 224)
  ctx.fillText('ĐIỂM TRUNG BÌNH', 710, 224)

  ctx.fillStyle = '#14221f'
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif'
  ctx.fillText(info.studentName, 72, 260)
  ctx.font = '600 20px "Segoe UI", Arial, sans-serif'
  ctx.fillText(classText(info.className), 430, 260)

  ctx.fillStyle = '#1c4b38'
  ctx.font = 'bold 42px "Segoe UI", Arial, sans-serif'
  ctx.fillText(info.average, 710, 272)

  ctx.fillStyle = '#57675f'
  ctx.font = '500 16px "Segoe UI", Arial, sans-serif'
  ctx.fillText(`Mã HS: ${info.studentCode}   ·   Hoàn thành bài: ${info.completionText}`, 72, 300)

  let y = 362
  ctx.fillStyle = '#14221f'
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif'
  ctx.fillText('CHI TIẾT CÁC BÀI KIỂM TRA & BÀI TẬP', 48, y)
  y += 20

  ctx.fillStyle = '#e6f0eb'
  ctx.fillRect(48, y, W - 96, 44)
  ctx.fillStyle = '#133628'
  ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif'
  ctx.fillText('Tên bài tập / kiểm tra', 66, y + 28)
  ctx.fillText('Phân loại', 500, y + 28)
  ctx.fillText('Ngày', 690, y + 28)
  ctx.textAlign = 'right'
  ctx.fillText('Điểm', W - 66, y + 28)
  ctx.textAlign = 'left'
  y += 44

  rows.forEach((r, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#fafcf9'
    ctx.fillRect(48, y, W - 96, 54)
    ctx.strokeStyle = '#e8ece6'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(48, y + 54)
    ctx.lineTo(W - 48, y + 54)
    ctx.stroke()

    ctx.fillStyle = '#14221f'
    ctx.font = '600 17px "Segoe UI", Arial, sans-serif'
    ctx.fillText(r.title.length > 38 ? r.title.slice(0, 36) + '…' : r.title, 66, y + 33)

    ctx.fillStyle = '#57675f'
    ctx.font = '500 15px "Segoe UI", Arial, sans-serif'
    ctx.fillText(r.kind, 500, y + 33)
    ctx.fillText(r.date, 690, y + 33)

    ctx.textAlign = 'right'
    ctx.fillStyle = '#133628'
    ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif'
    ctx.fillText(r.score, W - 66, y + 34)
    ctx.textAlign = 'left'
    y += 54
  })

  y += 28
  ctx.fillStyle = '#fef6e4'
  ctx.fillRect(48, y, W - 96, 128)
  ctx.strokeStyle = '#efd9aa'
  ctx.lineWidth = 1.5
  ctx.strokeRect(48, y, W - 96, 128)

  ctx.fillStyle = '#8b5e10'
  ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif'
  ctx.fillText('NHẬN XÉT CỦA THẦY / CÔ PHỤ TRÁCH', 68, y + 32)

  ctx.fillStyle = '#1f2d27'
  ctx.font = '500 18px "Segoe UI", Arial, sans-serif'
  const words = info.teacherNote.split(' ')
  let line = ''
  let lineY = y + 64
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > W - 140) {
      ctx.fillText(line, 68, lineY)
      line = w
      lineY += 26
    } else {
      line = test
    }
  }
  if (line) ctx.fillText(line, 68, lineY)

  ctx.fillStyle = '#6f7e75'
  ctx.font = '500 15px "Segoe UI", Arial, sans-serif'
  ctx.fillText('Phiếu báo điểm xuất từ hệ thống Study with Duy Anh — Gửi phụ huynh học sinh.', 48, H - 42)

  const a = document.createElement('a')
  a.href = canvas.toDataURL('image/png')
  a.download = `Phieu-bao-diem-${info.studentName.replace(/\s+/g, '-')}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
}
