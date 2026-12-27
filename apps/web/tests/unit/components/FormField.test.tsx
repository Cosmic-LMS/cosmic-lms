import '../../setup'
import { describe, it, expect } from 'bun:test'
import { render } from '@testing-library/react'
import { FormField } from '../../../app/components/FormField'
import { defaultFormFieldProps } from '../helpers/test-utils'

describe('FormField', () => {
  const renderFormField = (props: Partial<typeof defaultFormFieldProps & { placeholder?: string; hint?: string; required?: boolean; minLength?: number }> = {}) => {
    return render(<FormField {...defaultFormFieldProps} {...props} />)
  }

  it('should render label and input', () => {
    const { container } = renderFormField()

    // Check that label is rendered
    const label = container.querySelector(`label[for="${defaultFormFieldProps.id}"]`)
    expect(label).toBeDefined()
    expect(label?.textContent).toBe(defaultFormFieldProps.label)
    
    // Check that input is rendered
    const input = container.querySelector(`#${defaultFormFieldProps.id}`)
    expect(input).toBeDefined()
  })

  it('should render with placeholder', () => {
    const placeholder = 'Enter text here'
    const { container } = renderFormField({ placeholder })

    const input = container.querySelector(`#${defaultFormFieldProps.id}`) as HTMLInputElement
    expect(input).toBeDefined()
    expect(input.placeholder).toBe(placeholder)
  })

  it('should render hint text when provided', () => {
    const hint = 'This is a hint'
    const { container } = renderFormField({ hint })

    const hintElement = container.querySelector('p')
    expect(hintElement).toBeDefined()
    expect(hintElement?.textContent).toBe(hint)
  })

  it('should handle required attribute', () => {
    const { container } = renderFormField({ required: true })

    const input = container.querySelector(`#${defaultFormFieldProps.id}`) as HTMLInputElement
    expect(input).toBeDefined()
    expect(input.required).toBe(true)
  })

  it('should handle minLength attribute', () => {
    const minLength = 8
    const { container } = renderFormField({ minLength })

    const input = container.querySelector(`#${defaultFormFieldProps.id}`) as HTMLInputElement
    expect(input).toBeDefined()
    expect(input.minLength).toBe(minLength)
  })
})
