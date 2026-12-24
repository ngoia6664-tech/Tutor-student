import { memo, useMemo } from 'react'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
// CSS phải cùng phiên bản với katex mà rehype-katex dùng (hiện 0.16.x, xem `npm ls katex`): lệch bản thì tên lớp
// (strut / katex-strut...) không khớp, phân số mất cỡ chữ nhỏ + gạch ngang lệch. Đổi katex thì đổi cả hai.
import 'katex/dist/katex.min.css'
import { remarkAutoMath } from '../lib/autoMath.js'
import Figure, { FigureInLink } from './Figure.jsx'
import { remarkMarkdownContent } from './markdownContent.js'

// Nguồn ảnh để nguyên cho Figure kiểm bằng isAllowedImageSrc (lib/imagePolicy.js: ảnh nhúng base64, Storage của app,
// ảnh cùng trang); link khác theo mặc định react-markdown (chặn javascript:, data:...).
/** @param {string} url @param {string} key @param {any} node */
function urlTransform(url, key, node) {
  if (key === 'src' && node?.tagName === 'img') return url
  return defaultUrlTransform(url)
}

// Cấu hình cố định (tạo một lần): tránh mỗi lần vẽ lại tạo mảng / object mới
// remarkAutoMath (lib/autoMath.js): công thức viết bằng chữ thường (a/b, λ_min, x₁...) tự đổi thành LaTeX lúc hiển thị
/** @type {import('react-markdown').Options['remarkPlugins']} */
const SYNTAX = [remarkMath, [remarkGfm, { singleTilde: false }]]
/** @type {import('react-markdown').Options['rehypePlugins']} */
const REHYPE = [[rehypeKatex, { throwOnError: false, strict: false }]]
/** @type {import('react-markdown').Options['components']} */
const COMPONENTS = {
  // Link mở tab mới để học sinh không bị thoát khỏi ứng dụng
  a: ({ node: _node, children, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer"><FigureInLink.Provider value>{children}</FigureInLink.Provider></a>
  ),
  img: Figure,
  table: ({ node: _node, ...props }) => (
    <div className="md-table-scroll" role="region" aria-label="Bảng số liệu" tabIndex={0}><table {...props} /></div>
  ),
}

// Hiển thị Markdown có công thức: $...$ (cùng dòng) và $$...$$ (riêng dòng).
// memo: dựng Markdown + KaTeX rất nặng, chỉ vẽ lại khi nội dung đổi (gõ ở ô nhập khác trên trang không làm lag)
/** @param {{ children?: string, className?: string, images?: import('./markdownContent.js').QuestionImage[] }} props */
function Markdown({ children, className = '', images }) {
  /** @type {import('react-markdown').Options['remarkPlugins']} */
  const remark = useMemo(() => [...SYNTAX, [remarkMarkdownContent, { images }], remarkAutoMath], [images])
  return (
    <div className={`md ${className}`}>
      <ReactMarkdown remarkPlugins={remark} rehypePlugins={REHYPE} urlTransform={urlTransform} components={COMPONENTS}>
        {children || ''}
      </ReactMarkdown>
    </div>
  )
}

export default memo(Markdown)
