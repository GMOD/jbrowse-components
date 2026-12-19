import { observer } from 'mobx-react'

import InfoDialog from '../InfoDialog.tsx'

const HelpDialog = observer(function HelpDialog({
  handleClose,
}: {
  handleClose: () => void
}) {
  return (
    <InfoDialog
      open
      maxWidth="xl"
      onClose={() => {
        handleClose()
      }}
      title="Using the search box"
    >
      <h3>Searching</h3>
      <ul>
        <li>
          Jump to a feature or reference sequence by typing its name in the
          location box and pressing Enter.
        </li>
        <li>
          Jump to a specific region by typing the region into the location box
          as: <code>ref:start..end</code> or <code>ref:start-end</code>. Commas
          are allowed in the start and end coordinates. A space-separated list
          of locstrings can be used to open up multiple chromosomes at a time
        </li>
        <li>
          Coordinates can be abbreviated with a <code>k</code>, <code>M</code>{' '}
          or <code>G</code> unit, optionally followed by <code>b</code> or{' '}
          <code>bp</code>. A unit written once after the range applies to both
          ends, as a paper writes it.
        </li>
        <li>
          Find a group of reference sequences by typing a pattern containing{' '}
          <code>*</code>, which stands for any run of characters. The matches
          appear in the dropdown, with a row at the top that opens all of them
          at once. Useful on a fragmented or haplotype-resolved assembly, where
          the useful selection is a pattern rather than a list you keep by hand.
        </li>
      </ul>
      <h3>Example Searches</h3>
      <ul>
        <li>
          <code>BRCA</code> - searches for the feature named BRCA
        </li>
        <li>
          <code>chr4</code> - jumps to chromosome 4
        </li>
        <li>
          <code>chr4:79,500,000..80,000,000</code> - jumps the region on
          chromosome 4 between 79.5Mb and 80Mb.
        </li>
        <li>
          <code>chr4:79.5M-80M</code> - the same region, with unit suffixes
        </li>
        <li>
          <code>chr4:79.5-80 Mb</code> - the same region, with one unit for both
          ends
        </li>
        <li>
          <code>chr1:1-100 chr2:1-100</code> - create a split view of chr1:1-100
          and chr2:1-100
        </li>
        <li>
          <code>chr1 chr2 chr3</code> - open up multiple chromosomes at once
        </li>
        <li>
          <code>chr1:1-100[rev] chr2:1-100</code> - open up the first region in
          the horizontally flipped orientation
        </li>
        <li>
          <code>chr1 100 200</code> - use whitespace separated refname, start,
          end
        </li>
        <li>
          <code>*_hap1</code> - list every reference sequence whose name ends in
          _hap1, and offer to open all of them
        </li>
      </ul>
    </InfoDialog>
  )
})

export default HelpDialog
