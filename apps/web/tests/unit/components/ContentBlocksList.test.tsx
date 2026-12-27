import { screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, afterEach, mock, beforeEach } from 'bun:test'
import { renderComponent } from '../helpers/test-utils'
import ContentBlocksList, { ContentBlocksListRef } from '@/app/(authenticated)/editor/lesson/[id]/components/ContentBlocksList'
import { ContentBlock } from '@/app/types'
import React, { createRef } from 'react'

// Add missing DOM APIs for Lexical editor
if (typeof globalThis.DOMParser === 'undefined') {
    globalThis.DOMParser = class DOMParser {
        parseFromString(str: string, _type: string) {
            return { body: { innerHTML: str } }
        }
    } as any
}

if (typeof globalThis.MutationObserver === 'undefined') {
    globalThis.MutationObserver = class MutationObserver {
        constructor(_callback: any) {}
        observe() {}
        disconnect() {}
        takeRecords() { return [] }
    } as any
}

if (typeof globalThis.requestAnimationFrame === 'undefined') {
    globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0) as unknown as number
    globalThis.cancelAnimationFrame = (id: number) => clearTimeout(id)
}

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
    arrayMove: (arr: any[], from: number, to: number) => {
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

// Mock RichTextEditor to avoid Lexical DOM issues
mock.module('@/app/(authenticated)/editor/lesson/[id]/components/RichTextEditor', () => ({
    default: ({ initialContent, onChange, placeholder }: any) => (
        <textarea
            data-testid="rich-text-editor"
            defaultValue={initialContent}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder={placeholder}
        />
    ),
}))

// Helper to safely get mock call arguments - returns ContentBlock[] for our tests
const getMockCallBlocks = (mockFn: ReturnType<typeof mock>, callIndex = 0): ContentBlock[] => {
    const calls = mockFn.mock.calls as unknown[][]
    return (calls[callIndex]?.[0] ?? []) as ContentBlock[]
}

describe('ContentBlocksList', () => {
    const mockOnBlocksChange = mock((__blocks: ContentBlock[]) => {})

    const mockBlocks: ContentBlock[] = [
        {
            id: 'block-1',
            lessonId: 1,
            type: 'text',
            content: { text: 'Hello World' },
            position: 0,
            isActive: true,
        },
        {
            id: 'block-2',
            lessonId: 1,
            type: 'code',
            content: { code: 'console.log("test")', language: 'javascript' },
            position: 1,
            isActive: true,
        },
    ]

    beforeEach(() => {
        mockOnBlocksChange.mockReset()
    })

    afterEach(() => {
        cleanup()
    })

    describe('Rendering', () => {
        it('renders empty state when no blocks', () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            expect(screen.getByText(/no content blocks/i)).toBeDefined()
        })

        it('renders content blocks header', () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            expect(screen.getByText(/content blocks/i)).toBeDefined()
        })

        it('renders add block section', () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            expect(screen.getByText(/select your first block type/i)).toBeDefined()
        })

        it('renders blocks when provided', () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={mockBlocks}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            // Should render sortable context with blocks
            expect(screen.getByTestId('sortable-context')).toBeDefined()
        })
    })

    describe('Block Creation', () => {
        it('creates text block when text button clicked', () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            
            const textButton = screen.getByRole('button', { name: /text/i })
            fireEvent.click(textButton)
            
            // May be called multiple times due to React StrictMode, check at least once
            expect(mockOnBlocksChange.mock.calls.length).toBeGreaterThanOrEqual(1)
            const calledWith = getMockCallBlocks(mockOnBlocksChange)
            expect(calledWith.length).toBe(1)
            expect(calledWith[0]!.type).toBe('text')
            expect(calledWith[0]!.id).toContain('temp-')
        })

        it('creates code block when code button clicked', async () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )

            // Wait for feature flags to load (code button only appears when content_block_code flag is enabled)
            const codeButton = await waitFor(() => screen.getByRole('button', { name: /code/i }))
            fireEvent.click(codeButton)

            expect(mockOnBlocksChange.mock.calls.length).toBeGreaterThanOrEqual(1)
            const calledWith = getMockCallBlocks(mockOnBlocksChange)
            expect(calledWith[0]!.type).toBe('code')
            expect(calledWith[0]!.content.language).toBe('javascript')
        })

        it('creates test block with default options', async () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )

            // Wait for feature flags to load (test button only appears when content_block_test flag is enabled)
            const testButton = await waitFor(() => screen.getByRole('button', { name: /test/i }))
            fireEvent.click(testButton)

            expect(mockOnBlocksChange.mock.calls.length).toBeGreaterThanOrEqual(1)
            const calledWith = getMockCallBlocks(mockOnBlocksChange)
            expect(calledWith[0]!.type).toBe('test')
            expect(calledWith[0]!.content.questionType).toBe('multiple-choice')
            expect(calledWith[0]!.content.options.length).toBe(2)
        })

        it('creates video block', () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            
            const videoButton = screen.getByRole('button', { name: /video/i })
            fireEvent.click(videoButton)
            
            expect(mockOnBlocksChange.mock.calls.length).toBeGreaterThanOrEqual(1)
            const calledWith = getMockCallBlocks(mockOnBlocksChange)
            expect(calledWith[0]!.type).toBe('video')
            expect(calledWith[0]!.content.url).toBe('')
        })

        it('creates image block', () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            
            const imageButton = screen.getByRole('button', { name: /image/i })
            fireEvent.click(imageButton)
            
            expect(mockOnBlocksChange.mock.calls.length).toBeGreaterThanOrEqual(1)
            const calledWith = getMockCallBlocks(mockOnBlocksChange)
            expect(calledWith[0]!.type).toBe('image')
        })

        it('creates button block', () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            
            const buttonBtn = screen.getByRole('button', { name: /button/i })
            fireEvent.click(buttonBtn)
            
            expect(mockOnBlocksChange.mock.calls.length).toBeGreaterThanOrEqual(1)
            const calledWith = getMockCallBlocks(mockOnBlocksChange)
            expect(calledWith[0]!.type).toBe('button')
            expect(calledWith[0]!.content.text).toBe('Continue')
        })

        it('assigns correct position to new blocks', () => {
            const { container } = renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={mockBlocks}
                    onBlocksChange={mockOnBlocksChange}
                />
            )

            // InsertBlockButton requires hover + click to open dropdown
            const insertAreas = container.querySelectorAll('.relative.group.py-1')
            const lastInsertArea = insertAreas[insertAreas.length - 1]!
            fireEvent.mouseEnter(lastInsertArea)
            // Click the plus button inside the insert area
            const plusButton = lastInsertArea.querySelector('button')!
            fireEvent.click(plusButton)
            // Now click the text button from the dropdown
            const textButton = screen.getByRole('button', { name: /text/i })
            fireEvent.click(textButton)

            const calledWith = getMockCallBlocks(mockOnBlocksChange)
            // New block should be at position 2 (after existing 2 blocks)
            const newBlock = calledWith.find((b: ContentBlock) => b.id.startsWith('temp-'))
            expect(newBlock!.position).toBe(2)
        })
    })

    describe('Ref API', () => {
        it('exposes getBlocks method via ref', () => {
            const ref = createRef<ContentBlocksListRef>()
            
            renderComponent(
                <ContentBlocksList
                    ref={ref}
                    lessonId={1}
                    initialBlocks={mockBlocks}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            
            expect(ref.current).toBeDefined()
            expect(ref.current?.getBlocks).toBeDefined()
            expect(typeof ref.current?.getBlocks).toBe('function')
        })

        it('getBlocks returns current blocks state', () => {
            const ref = createRef<ContentBlocksListRef>()
            
            renderComponent(
                <ContentBlocksList
                    ref={ref}
                    lessonId={1}
                    initialBlocks={mockBlocks}
                    onBlocksChange={mockOnBlocksChange}
                />
            )
            
            const blocks = ref.current?.getBlocks()
            expect(blocks?.length).toBe(2)
            expect(blocks?.[0]?.id).toBe('block-1')
            expect(blocks?.[1]?.id).toBe('block-2')
        })
    })

    describe('Block Types', () => {
        it('renders all block type buttons', async () => {
            renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={[]}
                    onBlocksChange={mockOnBlocksChange}
                />
            )

            // Base block buttons are available immediately
            expect(screen.getByRole('button', { name: /text/i })).toBeDefined()
            expect(screen.getByRole('button', { name: /image/i })).toBeDefined()
            expect(screen.getByRole('button', { name: /button/i })).toBeDefined()
            expect(screen.getByRole('button', { name: /video/i })).toBeDefined()

            // Extended block buttons require feature flags to load
            await waitFor(() => {
                expect(screen.getByRole('button', { name: /code/i })).toBeDefined()
                expect(screen.getByRole('button', { name: /test/i })).toBeDefined()
            })
        })
    })

    describe('Position Management', () => {
        it('updates positions when blocks change', () => {
            const { container } = renderComponent(
                <ContentBlocksList
                    lessonId={1}
                    initialBlocks={mockBlocks}
                    onBlocksChange={mockOnBlocksChange}
                />
            )

            // InsertBlockButton requires hover + click to open dropdown
            const insertAreas = container.querySelectorAll('.relative.group.py-1')
            const lastInsertArea = insertAreas[insertAreas.length - 1]!
            fireEvent.mouseEnter(lastInsertArea)
            const plusButton = lastInsertArea.querySelector('button')!
            fireEvent.click(plusButton)
            const textButton = screen.getByRole('button', { name: /text/i })
            fireEvent.click(textButton)

            const calledWith = getMockCallBlocks(mockOnBlocksChange)
            // All blocks should have sequential positions
            calledWith.forEach((block: ContentBlock, index: number) => {
                expect(block.position).toBe(index)
            })
        })
    })
})
