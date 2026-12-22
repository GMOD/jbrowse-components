import { observer } from 'mobx-react'

import { sampleSections } from './NoConfigMessageSampleData.ts'

const NoConfigMessage = observer(function NoConfigMessage() {
  return (
    <div>
      <p>Sample data (local test data, requires dev server)</p>
      <div style={{ columns: 2, columnGap: 32 }}>
        {sampleSections.map(({ title, links }) => (
          <div key={title} style={{ breakInside: 'avoid' }}>
            <h3 style={{ margin: '0 0 4px' }}>{title}</h3>
            <ul style={{ marginTop: 0 }}>
              {links.map(({ href, label }) => (
                <li key={label}>
                  <a href={href}>{label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
})

export default NoConfigMessage
