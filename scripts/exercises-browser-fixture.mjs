export async function inBrowser(url,owner,run) {
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL,headless:true})
  try {
    const origin=new URL(url).origin
    const errors=[]
    async function tab(width,height) {
      const page=await browser.newPage({locale:'de-DE',viewport:{width,height}})
      page.setDefaultTimeout(7500)
      page.on('pageerror',err=>errors.push(err.message))
      return page
    }
    const page=await tab(1260,920)
    const [name,value]=owner.cookie.split('=')
    await page.context().addCookies([{name,value,url:origin+'/',httpOnly:true,sameSite:'Strict'}])
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
    const modal=page.getByRole('dialog')
    await run({origin,errors,tab,page,button,modal})
  } finally {await browser.close()}
}
