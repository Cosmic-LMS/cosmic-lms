import { screen, cleanup } from '@testing-library/react'
import { describe, it, expect, afterEach, mock } from 'bun:test'
import { renderComponent } from '../helpers/test-utils'
import { ContentBlockRenderer } from '@/app/(routes)/lesson/[id]/components/ContentBlockRenderer'
import { ContentBlock } from '@/app/types'
import React from 'react'

// Mock VideoPlayer
mock.module('@/app/components/ui/VideoPlayer', () => ({
  VideoPlayer: ({
    src,
    title,
    poster,
    subtitles,
    className,
  }: {
    src: string
    title?: string
    poster?: string
    subtitles?: Array<{ src: string; label: string; language: string; default?: boolean }>
    className?: string
  }) => (
    <div
      data-testid="video-player"
      data-src={src}
      data-title={title || ''}
      data-poster={poster || ''}
      data-subtitles={subtitles ? JSON.stringify(subtitles) : ''}
      data-classname={className || ''}
    >
      VideoPlayer Mock
    </div>
  ),
}))

// Note: TestBlock and TaskBlockRenderer mocks removed to avoid global mock pollution
// This test only tests video blocks, so those components are not needed

describe('ContentBlockRenderer - Video Block', () => {
  const mockOnInteract = mock(() => {})
  const mockTLesson = (key: string, _params?: Record<string, string>) => key

  const createVideoBlock = (overrides?: Partial<ContentBlock>): ContentBlock => ({
    id: 'video-block-1',
    lessonId: 1,
    type: 'video',
    content: {},
    position: 0,
    isActive: true,
    ...overrides,
  })

  afterEach(() => {
    cleanup()
  })

  describe('Video Rendering', () => {
    it('renders VideoPlayer for video block type', () => {
      const block = createVideoBlock({
        content: { url: 'https://youtube.com/watch?v=test123' },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      expect(screen.getByTestId('video-player')).toBeDefined()
    })

    it('uses block.mediaUrl as primary source', () => {
      const block = createVideoBlock({
        mediaUrl: 'https://youtube.com/watch?v=mediaUrl123',
        content: { url: 'https://youtube.com/watch?v=contentUrl456' },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-src')).toBe('https://youtube.com/watch?v=mediaUrl123')
    })

    it('falls back to content.url when mediaUrl is empty', () => {
      const block = createVideoBlock({
        mediaUrl: '',
        content: { url: 'https://youtube.com/watch?v=contentUrl456' },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-src')).toBe('https://youtube.com/watch?v=contentUrl456')
    })

    it('falls back to content.url when mediaUrl is undefined', () => {
      const block = createVideoBlock({
        content: { url: 'https://vimeo.com/123456' },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-src')).toBe('https://vimeo.com/123456')
    })

    it('renders empty src when no URL is provided', () => {
      const block = createVideoBlock({
        content: {},
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-src')).toBe('')
    })
  })

  describe('Poster', () => {
    it('passes poster from content.poster', () => {
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          poster: 'https://example.com/poster.jpg',
        },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-poster')).toBe('https://example.com/poster.jpg')
    })

    it('falls back to content.thumbnail for poster', () => {
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          thumbnail: 'https://example.com/thumbnail.jpg',
        },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-poster')).toBe('https://example.com/thumbnail.jpg')
    })

    it('prefers poster over thumbnail', () => {
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          poster: 'https://example.com/poster.jpg',
          thumbnail: 'https://example.com/thumbnail.jpg',
        },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-poster')).toBe('https://example.com/poster.jpg')
    })

    it('renders without poster when not provided', () => {
      const block = createVideoBlock({
        content: { url: 'https://youtube.com/watch?v=test123' },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-poster')).toBe('')
    })
  })

  describe('Subtitles', () => {
    it('passes subtitles array correctly', () => {
      const subtitles = [
        { src: '/en.vtt', label: 'English', language: 'en', default: true },
        { src: '/ru.vtt', label: 'Russian', language: 'ru' },
      ]
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          subtitles,
        },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-subtitles')).toBe(JSON.stringify(subtitles))
    })

    it('renders without subtitles when not provided', () => {
      const block = createVideoBlock({
        content: { url: 'https://youtube.com/watch?v=test123' },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-subtitles')).toBe('')
    })
  })

  describe('Title', () => {
    it('passes title to VideoPlayer', () => {
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          title: 'My Video Title',
        },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-title')).toBe('My Video Title')
    })
  })

  describe('Caption', () => {
    it('renders caption below video when provided', () => {
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          caption: 'This is the video caption',
        },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      expect(screen.getByText('This is the video caption')).toBeDefined()
    })

    it('does not render caption when not provided', () => {
      const block = createVideoBlock({
        content: { url: 'https://youtube.com/watch?v=test123' },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      // VideoPlayer should be there
      expect(screen.getByTestId('video-player')).toBeDefined()

      // But no additional paragraph elements with caption styling
      const container = document.querySelector('.my-6')
      const paragraphs = container?.querySelectorAll('p')
      expect(paragraphs?.length || 0).toBe(0)
    })

    it('caption has correct styling', () => {
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          caption: 'Styled caption',
        },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const caption = screen.getByText('Styled caption')
      expect(caption.className).toContain('text-center')
      expect(caption.className).toContain('text-slate-500')
      expect(caption.className).toContain('text-sm')
    })
  })

  describe('Styling', () => {
    it('applies shadow-2xl className to VideoPlayer', () => {
      const block = createVideoBlock({
        content: { url: 'https://youtube.com/watch?v=test123' },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-classname')).toBe('shadow-2xl')
    })

    it('wraps video in container with my-6 margin', () => {
      const block = createVideoBlock({
        content: { url: 'https://youtube.com/watch?v=test123' },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const container = document.querySelector('.my-6')
      expect(container).toBeDefined()
      expect(container?.querySelector('[data-testid="video-player"]')).toBeDefined()
    })
  })

  describe('JSON Content Parsing', () => {
    it('handles content as object', () => {
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          poster: 'https://example.com/poster.jpg',
        },
      })

      renderComponent(
        <ContentBlockRenderer
          block={block}
          onInteract={mockOnInteract}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-src')).toBe('https://youtube.com/watch?v=test123')
      expect(player.getAttribute('data-poster')).toBe('https://example.com/poster.jpg')
    })
  })
})
