import { screen, cleanup, fireEvent } from '@testing-library/react'
import { describe, it, expect, afterEach, mock, beforeEach } from 'bun:test'
import { renderComponent } from '../helpers/test-utils'
import InlineBlock from '@/app/(authenticated)/editor/lesson/[id]/components/InlineBlock'
import { ContentBlock } from '@/app/types'
import React from 'react'

// Mock @dnd-kit modules
mock.module('@dnd-kit/core', () => ({
  DndContext: ({ children }: { children: React.ReactNode }) => <div data-testid="dnd-context">{children}</div>,
  closestCenter: () => {},
  KeyboardSensor: class {},
  PointerSensor: class {},
  useSensor: () => ({}),
  useSensors: () => [],
}))

mock.module('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: React.ReactNode }) => <div data-testid="sortable-context">{children}</div>,
  sortableKeyboardCoordinates: () => {},
  verticalListSortingStrategy: {},
  arrayMove: (arr: unknown[], from: number, to: number) => {
    const result = [...arr]
    const [removed] = result.splice(from, 1)
    result.splice(to, 0, removed)
    return result
  },
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: () => {},
    transform: null,
    transition: null,
    isDragging: false,
  }),
}))

mock.module('@dnd-kit/utilities', () => ({
  CSS: {
    Transform: {
      toString: () => '',
    },
  },
}))

// Mock RichTextEditor
mock.module('@/app/(authenticated)/editor/lesson/[id]/components/RichTextEditor', () => ({
  default: ({ initialContent, onChange, placeholder }: {
    initialContent: string
    onChange?: (value: string) => void
    placeholder?: string
  }) => (
    <textarea
      data-testid="rich-text-editor"
      defaultValue={initialContent}
      onChange={(e) => onChange?.(e.target.value)}
      placeholder={placeholder}
    />
  ),
}))

// Mock VideoPlayer
mock.module('@/app/components/ui/VideoPlayer', () => ({
  VideoPlayer: ({ src, poster, subtitles }: {
    src: string
    poster?: string
    subtitles?: Array<{ src: string; label: string; language: string; default?: boolean }>
  }) => (
    <div
      data-testid="video-player"
      data-src={src}
      data-poster={poster || ''}
      data-subtitles={subtitles ? JSON.stringify(subtitles) : ''}
    >
      VideoPlayer Mock
    </div>
  ),
}))

// Mock ImageUploadInput
mock.module('@/app/components/ui/ImageUploadInput', () => ({
  default: ({ value, onChange, placeholder }: {
    value: string
    onChange: (value: string) => void
    placeholder?: string
  }) => (
    <input
      data-testid="image-upload-input"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
    />
  ),
}))

// Mock editors
mock.module('@/app/(authenticated)/editor/lesson/[id]/components/editors', () => ({
  TestBlockEditor: () => <div data-testid="test-block-editor">Test Editor</div>,
  ModalBlockEditor: () => <div data-testid="modal-block-editor">Modal Editor</div>,
  TaskBlockEditor: () => <div data-testid="task-block-editor">Task Editor</div>,
  blockTypeIcons: {
    text: () => <span>T</span>,
    video: () => <span>V</span>,
    image: () => <span>I</span>,
    code: () => <span>C</span>,
    test: () => <span>Q</span>,
    button: () => <span>B</span>,
  },
  getBlockTypeLabel: (type: string) => type.charAt(0).toUpperCase() + type.slice(1),
}))

describe('InlineBlock - Video Block', () => {
  const mockOnUpdate = mock((_data: Partial<ContentBlock>) => {})
  const mockOnDelete = mock(() => {})

  const createVideoBlock = (overrides?: Partial<ContentBlock>): ContentBlock => ({
    id: 'video-block-1',
    lessonId: 1,
    type: 'video',
    content: {},
    position: 0,
    isActive: true,
    ...overrides,
  })

  beforeEach(() => {
    mockOnUpdate.mockReset()
    mockOnDelete.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  describe('Rendering', () => {
    it('renders video block with URL input', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      expect(screen.getByPlaceholderText(/youtube\.com/i)).toBeDefined()
    })

    it('renders block type label', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      expect(screen.getByText('Video')).toBeDefined()
    })

    it('renders delete button in action menu', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      // Open the action menu dropdown
      fireEvent.click(screen.getByTestId('block-menu-toggle'))

      expect(screen.getByTestId('delete-block')).toBeDefined()
    })

    it('renders advanced settings toggle', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      expect(screen.getByText(/advanced/i)).toBeDefined()
    })
  })

  describe('Video URL Input', () => {
    it('displays existing video URL', () => {
      const block = createVideoBlock({
        content: { url: 'https://youtube.com/watch?v=test123' },
      })

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      const input = screen.getByPlaceholderText(/youtube\.com/i) as HTMLInputElement
      expect(input.value).toBe('https://youtube.com/watch?v=test123')
    })

    it('displays mediaUrl as fallback', () => {
      const block = createVideoBlock({
        mediaUrl: 'https://vimeo.com/123456',
        content: {},
      })

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      const input = screen.getByPlaceholderText(/youtube\.com/i) as HTMLInputElement
      expect(input.value).toBe('https://vimeo.com/123456')
    })

    it('calls onUpdate with both mediaUrl and content.url when URL changes', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      const input = screen.getByPlaceholderText(/youtube\.com/i)
      fireEvent.change(input, { target: { value: 'https://youtube.com/watch?v=new123' } })

      // Should update mediaUrl
      expect(mockOnUpdate).toHaveBeenCalledWith({ mediaUrl: 'https://youtube.com/watch?v=new123' })

      // Should also update content.url
      expect(mockOnUpdate).toHaveBeenCalledWith({
        content: expect.objectContaining({ url: 'https://youtube.com/watch?v=new123' }),
      })
    })
  })

  describe('Video Preview', () => {
    it('renders VideoPlayer when URL is set', () => {
      const block = createVideoBlock({
        content: { url: 'https://youtube.com/watch?v=test123' },
      })

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      const player = screen.getByTestId('video-player')
      expect(player).toBeDefined()
      expect(player.getAttribute('data-src')).toBe('https://youtube.com/watch?v=test123')
    })

    it('renders VideoPlayer when mediaUrl is set', () => {
      const block = createVideoBlock({
        mediaUrl: 'https://vimeo.com/123456',
      })

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-src')).toBe('https://vimeo.com/123456')
    })

    it('does not render VideoPlayer when no URL is set', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      expect(screen.queryByTestId('video-player')).toBeNull()
    })

    it('passes poster to VideoPlayer', () => {
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          poster: 'https://example.com/poster.jpg',
        },
      })

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-poster')).toBe('https://example.com/poster.jpg')
    })

    it('passes subtitles to VideoPlayer', () => {
      const subtitles = [{ src: '/en.vtt', label: 'English', language: 'en', default: true }]
      const block = createVideoBlock({
        content: {
          url: 'https://youtube.com/watch?v=test123',
          subtitles,
        },
      })

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      const player = screen.getByTestId('video-player')
      expect(player.getAttribute('data-subtitles')).toBe(JSON.stringify(subtitles))
    })
  })

  describe('Advanced Settings', () => {
    it('shows poster input when advanced settings expanded', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      // Click to expand advanced settings
      const details = document.querySelector('details')!
      details.open = true

      // Poster input should now be visible
      expect(screen.getByPlaceholderText(/poster/i)).toBeDefined()
    })

    it('shows subtitles input when advanced settings expanded', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      // Expand advanced settings
      const details = document.querySelector('details')!
      details.open = true

      expect(screen.getByPlaceholderText(/subtitles/i)).toBeDefined()
    })

    it('shows caption input when advanced settings expanded', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      // Expand advanced settings
      const details = document.querySelector('details')!
      details.open = true

      expect(screen.getByPlaceholderText(/description/i)).toBeDefined()
    })

    it('updates poster when poster input changes', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      // Expand advanced settings
      const details = document.querySelector('details')!
      details.open = true

      const posterInput = screen.getByPlaceholderText(/poster/i)
      fireEvent.change(posterInput, { target: { value: 'https://example.com/new-poster.jpg' } })

      expect(mockOnUpdate).toHaveBeenCalledWith({
        content: expect.objectContaining({ poster: 'https://example.com/new-poster.jpg' }),
      })
    })

    it('updates subtitlesUrl and creates subtitles array when subtitles input changes', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      // Expand advanced settings
      const details = document.querySelector('details')!
      details.open = true

      const subtitlesInput = screen.getByPlaceholderText(/subtitles/i)
      fireEvent.change(subtitlesInput, { target: { value: 'https://example.com/en.vtt' } })

      expect(mockOnUpdate).toHaveBeenCalledWith({
        content: expect.objectContaining({
          subtitlesUrl: 'https://example.com/en.vtt',
          subtitles: expect.arrayContaining([
            expect.objectContaining({
              src: 'https://example.com/en.vtt',
              default: true,
            }),
          ]),
        }),
      })
    })

    it('clears subtitles array when subtitles URL is removed', () => {
      const block = createVideoBlock({
        content: {
          subtitlesUrl: 'https://example.com/en.vtt',
          subtitles: [{ src: 'https://example.com/en.vtt', label: 'English', language: 'en' }],
        },
      })

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      // Expand advanced settings
      const details = document.querySelector('details')!
      details.open = true

      const subtitlesInput = screen.getByPlaceholderText(/subtitles/i)
      fireEvent.change(subtitlesInput, { target: { value: '' } })

      expect(mockOnUpdate).toHaveBeenCalledWith({
        content: expect.objectContaining({
          subtitlesUrl: '',
          subtitles: undefined,
        }),
      })
    })

    it('updates caption when caption input changes', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      // Expand advanced settings
      const details = document.querySelector('details')!
      details.open = true

      const captionInput = screen.getByPlaceholderText(/description/i)
      fireEvent.change(captionInput, { target: { value: 'My video caption' } })

      expect(mockOnUpdate).toHaveBeenCalledWith({
        content: expect.objectContaining({ caption: 'My video caption' }),
      })
    })
  })

  describe('Delete Functionality', () => {
    it('calls onDelete when delete button is clicked', () => {
      const block = createVideoBlock()

      renderComponent(
        <InlineBlock block={block} onUpdate={mockOnUpdate} onDelete={mockOnDelete} />
      )

      // Open the action menu dropdown
      fireEvent.click(screen.getByTestId('block-menu-toggle'))

      const deleteButton = screen.getByTestId('delete-block')
      fireEvent.click(deleteButton)

      expect(mockOnDelete).toHaveBeenCalled()
    })
  })
})
