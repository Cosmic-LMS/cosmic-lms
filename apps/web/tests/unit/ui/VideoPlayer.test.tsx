import { screen, cleanup, fireEvent } from '@testing-library/react'
import { describe, it, expect, afterEach } from 'bun:test'
import { renderComponent } from '../helpers/test-utils'
import { VideoPlayer } from '@/app/components/ui/VideoPlayer'

describe('VideoPlayer', () => {
  afterEach(() => {
    cleanup()
  })

  describe('Rendering', () => {
    it('renders "No video source" when src is empty', () => {
      renderComponent(<VideoPlayer src="" />)
      expect(screen.getByText('No video source')).toBeDefined()
    })

    it('renders player container when src is provided', () => {
      const { container } = renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)
      // Container should have the player classes
      expect(container.querySelector('.bg-black.rounded-xl')).toBeDefined()
    })

    it('renders title overlay when title is provided', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" title="Test Video" />)
      expect(screen.getByText('Test Video')).toBeDefined()
    })

    it('does not render subtitles toggle when no subtitles provided', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)
      expect(screen.queryByLabelText('Toggle subtitles')).toBeNull()
    })

    it('renders subtitles toggle when subtitles are provided', () => {
      renderComponent(
        <VideoPlayer
          src="https://example.com/video.mp4"
          subtitles={[{ src: '/sub.vtt', label: 'English', language: 'en', default: true }]}
        />
      )
      expect(screen.getByLabelText('Toggle subtitles')).toBeDefined()
    })

    it('applies className prop to container', () => {
      const { container } = renderComponent(
        <VideoPlayer src="https://example.com/video.mp4" className="custom-class" />
      )
      expect(container.querySelector('.custom-class')).toBeDefined()
    })
  })

  describe('Controls', () => {
    it('shows play button when not playing', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)
      expect(screen.getByLabelText('Play video')).toBeDefined()
    })

    it('toggles to pause button on center button click', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)

      const playButton = screen.getByLabelText('Play video')
      fireEvent.click(playButton)

      // After click, button should show pause
      expect(screen.getByLabelText('Pause video')).toBeDefined()
    })

    it('toggles to pause button on bottom control button click', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)

      const playButton = screen.getByLabelText('Play')
      fireEvent.click(playButton)

      // After click, button should show pause
      expect(screen.getByLabelText('Pause')).toBeDefined()
    })

    it('toggles mute on mute button click', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)

      const muteButton = screen.getByLabelText('Mute')
      fireEvent.click(muteButton)

      expect(screen.getByLabelText('Unmute')).toBeDefined()
    })

    it('toggles back to mute button on unmute click', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)

      // Mute first
      fireEvent.click(screen.getByLabelText('Mute'))
      expect(screen.getByLabelText('Unmute')).toBeDefined()

      // Unmute
      fireEvent.click(screen.getByLabelText('Unmute'))
      expect(screen.getByLabelText('Mute')).toBeDefined()
    })

    it('opens settings menu on settings button click', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)

      const settingsButton = screen.getByLabelText('Settings')
      fireEvent.click(settingsButton)

      // Settings menu should show speed slider with label and current rate
      expect(screen.getByText('Speed')).toBeDefined()
      expect(screen.getByText('Normal')).toBeDefined()
      // Slider min/max labels
      expect(screen.getByText('0.5x')).toBeDefined()
      expect(screen.getByText('2x')).toBeDefined()
    })

    it('closes settings menu on second settings button click', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)

      const settingsButton = screen.getByLabelText('Settings')
      fireEvent.click(settingsButton)
      expect(screen.getByText('Speed')).toBeDefined()

      // Click settings again to close
      fireEvent.click(settingsButton)
      expect(screen.queryByText('Speed')).toBeNull()
    })

    it('shows speed slider in settings menu', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)

      fireEvent.click(screen.getByLabelText('Settings'))

      // Speed is a pointer-driven custom slider (role="slider"), not an <input type="range">
      const speedSlider = screen.getByRole('slider', { name: 'Speed' })
      expect(speedSlider.getAttribute('aria-valuemin')).toBe('0.5')
      expect(speedSlider.getAttribute('aria-valuemax')).toBe('2')
    })

    it('renders fullscreen button', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)
      expect(screen.getByLabelText('Fullscreen')).toBeDefined()
    })

    it('renders progress bar', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)

      // Find progress bar by its properties
      const progressBar = document.querySelector('input[type="range"][step="0.1"]') as HTMLInputElement
      expect(progressBar).toBeDefined()
      expect(progressBar.min).toBe('0')
    })

    it('renders volume slider', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)

      const volumeSlider = document.querySelector('input[type="range"][step="0.05"]') as HTMLInputElement
      expect(volumeSlider).toBeDefined()
      expect(volumeSlider.max).toBe('1')
    })

    it('toggles subtitles button state on click', () => {
      renderComponent(
        <VideoPlayer
          src="https://example.com/video.mp4"
          subtitles={[{ src: '/sub.vtt', label: 'English', language: 'en' }]}
        />
      )

      const subtitlesButton = screen.getByLabelText('Toggle subtitles')

      // Check initial class (not enabled by default without default: true)
      expect(subtitlesButton.className).toContain('hover:bg-white/10')

      // Click to enable
      fireEvent.click(subtitlesButton)
      expect(subtitlesButton.className).toContain('bg-indigo-500/30')
    })

    it('subtitles enabled by default when default flag is true', () => {
      renderComponent(
        <VideoPlayer
          src="https://example.com/video.mp4"
          subtitles={[{ src: '/sub.vtt', label: 'English', language: 'en', default: true }]}
        />
      )

      const subtitlesButton = screen.getByLabelText('Toggle subtitles')
      expect(subtitlesButton.className).toContain('bg-indigo-500/30')
    })
  })

  describe('Accessibility', () => {
    it('has aria-label on center play/pause button', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)
      expect(screen.getByLabelText('Play video')).toBeDefined()
    })

    it('has aria-label on bottom play/pause button', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)
      expect(screen.getByLabelText('Play')).toBeDefined()
    })

    it('has aria-label on mute button', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)
      expect(screen.getByLabelText('Mute')).toBeDefined()
    })

    it('has aria-label on settings button', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)
      expect(screen.getByLabelText('Settings')).toBeDefined()
    })

    it('has aria-label on fullscreen button', () => {
      renderComponent(<VideoPlayer src="https://example.com/video.mp4" />)
      expect(screen.getByLabelText('Fullscreen')).toBeDefined()
    })

    it('has aria-label on subtitles button when subtitles present', () => {
      renderComponent(
        <VideoPlayer
          src="https://example.com/video.mp4"
          subtitles={[{ src: '/sub.vtt', label: 'English', language: 'en' }]}
        />
      )
      expect(screen.getByLabelText('Toggle subtitles')).toBeDefined()
    })

    it('all control buttons have type="button"', () => {
      renderComponent(
        <VideoPlayer
          src="https://example.com/video.mp4"
          subtitles={[{ src: '/sub.vtt', label: 'English', language: 'en' }]}
        />
      )

      const buttons = screen.getAllByRole('button')
      buttons.forEach(button => {
        expect(button.getAttribute('type')).toBe('button')
      })
    })
  })

  describe('Empty Source', () => {
    it('shows no video source message for empty string', () => {
      renderComponent(<VideoPlayer src="" />)
      expect(screen.getByText('No video source')).toBeDefined()
    })

    it('shows no video source message for undefined-like src', () => {
      renderComponent(<VideoPlayer src={undefined as unknown as string} />)
      expect(screen.getByText('No video source')).toBeDefined()
    })

    it('applies className even when no source', () => {
      const { container } = renderComponent(<VideoPlayer src="" className="test-empty" />)
      expect(container.querySelector('.test-empty')).toBeDefined()
    })
  })

  describe('Multiple Subtitles', () => {
    it('renders subtitles toggle with multiple subtitle tracks', () => {
      renderComponent(
        <VideoPlayer
          src="https://example.com/video.mp4"
          subtitles={[
            { src: '/en.vtt', label: 'English', language: 'en' },
            { src: '/ru.vtt', label: 'Russian', language: 'ru' },
          ]}
        />
      )
      expect(screen.getByLabelText('Toggle subtitles')).toBeDefined()
    })
  })
})
