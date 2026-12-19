import report from '@/public/downloads/interfaces.json'

export function InterfacePackages() {
  return <>
    <p>Checked on <time dateTime={report.checkedAt}>{report.checkedAt.slice(0, 10)}</time> (UTC).</p>
    <div className="overflow-x-auto">
      <table>
        <thead><tr><th>Package guide</th><th>Profile</th><th>Tests</th><th>Download</th></tr></thead>
        <tbody>
          {report.packages.map(pkg => <tr key={pkg.name}>
            <td><a href={'https://github.com/whatifthisworks/openhealth/tree/main/packages/' + pkg.name.split('/')[1]}>{pkg.name}</a></td>
            <td><code>{pkg.profile}</code></td>
            <td>{pkg.tests} {pkg.status}</td>
            <td><a download href={'/downloads/' + pkg.archive} aria-label={'Download ' + pkg.name + ' ' + pkg.version}>{pkg.version} .tgz</a></td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </>
}
