import Link from 'next/link'

interface AuthLinkProps {
  text: string
  linkText: string
  href: string
}

export function AuthLink({ text, linkText, href }: AuthLinkProps) {
  return (
    <div className="mt-6 text-center text-sm text-gray-400">
      {text}{' '}
      <Link 
        href={href} 
        className="text-indigo-400 hover:text-indigo-300 transition-colors"
      >
        {linkText}
      </Link>
    </div>
  )
}

