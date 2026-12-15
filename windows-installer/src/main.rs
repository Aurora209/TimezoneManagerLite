#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
use anyhow::{anyhow, bail, Context, Result};
use eframe::egui;
use reqwest::blocking::Client;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{fs, io::{self, Read}, path::{Path, PathBuf}, process::Command, sync::mpsc, time::Duration};
const REPO: &str = "https://api.github.com/repos/Aurora209/TimezoneManagerLite/releases?per_page=100";
const LIMIT: u64 = 32 * 1024 * 1024;
#[derive(Deserialize,Clone)]
struct Asset { name: String, browser_download_url: String, digest: Option<String> }
#[derive(Deserialize,Clone)]
struct Release { tag_name: String, draft: bool, prerelease: bool, assets: Vec<Asset> }
fn version(s: &str) -> Option<(u32,u32,u32)> {
    let v: Vec<_> = s.split('.').map(str::parse::<u32>).collect::<std::result::Result<_,_>>().ok()?;
    if v.len()==3 {Some((v[0],v[1],v[2]))} else {None}
}
fn root() -> Result<PathBuf> { Ok(PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or_else(||anyhow!("LOCALAPPDATA is missing"))?).join("TimezoneManagerLite")) }
fn installed(p:&Path) -> Result<String> {
    let v:serde_json::Value=serde_json::from_slice(&fs::read(p.join("manifest.json"))?)?;
    if v["name"] != "Timezone Manager Lite" { bail!("Unexpected extension name"); }
    let s=v["version"].as_str().context("Missing version")?;
    version(s).context("Invalid version")?;
    Ok(s.to_owned())
}
fn client()->Result<Client>{Ok(Client::builder().user_agent("TimezoneManagerLite-Windows/0.1").timeout(Duration::from_secs(90)).build()?)}
fn latest(c:&Client)->Result<(Release,String,Asset)> {
    let releases:Vec<Release>=c.get(REPO).send()?.error_for_status()?.json()?;
    let mut candidates=Vec::new();
    for r in releases {
        if r.draft || r.prerelease {continue}
        let Some(s)=r.tag_name.strip_prefix('v').map(str::to_owned) else {continue};
        let Some(v)=version(&s) else {continue};
        if v.0!=0 {continue}
        let name=format!("TimezoneManagerLite_{}_ChromeStore.zip",s);
        if let Some(a)=r.assets.iter().find(|a|a.name==name).cloned(){candidates.push((v,r,s,a));}
    }
    let (_,r,s,a)=candidates.into_iter().max_by_key(|x|x.0).context("No stable v0.x extension ZIP found")?;
    Ok((r,s,a))
}
fn check_files(p:&Path)->Result<()> {
    installed(p)?;
    for f in ["main.js","bridge.js","shared/china-domains.js","shared/timezone-core.js","popup/popup.html","options/options.html"] {
        if !p.join(f).is_file(){bail!("Missing file: {f}")}
    }
    Ok(())
}
fn install()->Result<String>{
    let c=client()?;let (_,v,a)=latest(&c)?;
    let base=root()?;fs::create_dir_all(&base)?;
    let dest=base.join("Extension");let prev=base.join("Previous");
    if let Ok(old)=installed(&dest){if version(&old)>version(&v){bail!("Refusing an unintended downgrade")}}
    let expected=a.digest.as_deref().and_then(|s|s.strip_prefix("sha256:")).context("GitHub release asset has no SHA-256 digest")?;
    let url=format!("https://github.com/Aurora209/TimezoneManagerLite/releases/download/v{v}/{}",a.name);
    if a.browser_download_url!=url{bail!("Unexpected download URL")}
    let response=c.get(url).send()?.error_for_status()?;
    let mut bytes=Vec::new();response.take(LIMIT+1).read_to_end(&mut bytes)?;
    if bytes.len() as u64>LIMIT {bail!("ZIP exceeds size limit")}
    if format!("{:x}",Sha256::digest(&bytes))!=expected.to_ascii_lowercase(){bail!("SHA-256 mismatch")}
    let temp=tempfile::tempdir_in(&base)?;let stage=temp.path().join("stage");fs::create_dir(&stage)?;
    let mut archive=zip::ZipArchive::new(io::Cursor::new(bytes))?;
    let mut total=0u64;
    for i in 0..archive.len(){
        let mut f=archive.by_index(i)?;
        let path=f.enclosed_name().context("Unsafe archive path")?;
        if f.unix_mode().is_some_and(|m|m & 0o170000 == 0o120000){bail!("Symlink in ZIP")}
        total=total.checked_add(f.size()).context("Size overflow")?;
        if total>LIMIT{bail!("Uncompressed ZIP exceeds limit")}
        let out=stage.join(path);
        if f.is_dir(){fs::create_dir_all(&out)?;}else{
            if let Some(p)=out.parent(){fs::create_dir_all(p)?;}
            let mut w=fs::OpenOptions::new().write(true).create_new(true).open(out)?;
            io::copy(&mut f,&mut w)?;
        }
    }
    check_files(&stage)?;if installed(&stage)?!=v{bail!("Manifest version mismatch")}
    let old=temp.path().join("old");
    if dest.exists(){fs::rename(&dest,&old)?;}
    if let Err(e)=fs::rename(&stage,&dest){
        if old.exists(){if let Err(re)=fs::rename(&old,&dest){let saved=temp.keep();bail!("Restore failed: {re}. Previous files retained in {}",saved.display())}}
        return Err(e.into())
    }
    if old.exists(){
        if prev.exists(){if let Err(e)=fs::remove_dir_all(&prev){let saved=temp.keep();bail!("Installed, but backup cleanup failed: {e}. Previous files retained in {}",saved.display())}}
        if let Err(e)=fs::rename(&old,&prev){let saved=temp.keep();bail!("Installed, but backup move failed: {e}. Previous files retained in {}",saved.display())}
    }
    Ok(format!("Installed {v}. Load or reload the extension in Chrome."))
}
fn rollback()->Result<String>{
    let base=root()?;let dest=base.join("Extension");let prev=base.join("Previous");
    check_files(&prev)?;
    let temp=tempfile::tempdir_in(&base)?;let old=temp.path().join("old");
    if dest.exists(){fs::rename(&dest,&old)?;}
    if let Err(e)=fs::rename(&prev,&dest){
        if old.exists(){if let Err(re)=fs::rename(&old,&dest){let saved=temp.keep();bail!("Restore failed: {re}. Previous files retained in {}",saved.display())}}return Err(e.into())
    }
    if old.exists(){if let Err(e)=fs::rename(&old,&prev){let saved=temp.keep();bail!("Restored, but backup retained in {}: {e}",saved.display())}}
    Ok("Previous files restored. Reload in Chrome.".into())
}
fn open_folder()->Result<String>{let p=root()?.join("Extension");fs::create_dir_all(&p)?;Command::new("explorer.exe").arg(p).spawn()?;Ok("Opened installation folder.".into())}
fn open_chrome()->Result<String>{
    let candidates=[std::env::var_os("PROGRAMFILES"),std::env::var_os("PROGRAMFILES(X86)"),std::env::var_os("LOCALAPPDATA")];
    for p in candidates.into_iter().flatten(){let exe=PathBuf::from(p).join("Google/Chrome/Application/chrome.exe");if exe.is_file(){Command::new(exe).arg("chrome://extensions/").spawn()?;return Ok("Opened Chrome extensions.".into())}}
    bail!("Chrome not found. Open chrome://extensions/ manually.")
}
struct App{status:String, pending:Option<mpsc::Receiver<Result<String>>>,confirm:bool,roll:bool}
impl App{
    fn run(&mut self,ctx:&egui::Context, task:fn()->Result<String>){let(tx,rx)=mpsc::channel();self.pending=Some(rx);self.status="Working...".into();let ctx=ctx.clone();std::thread::spawn(move||{let _=tx.send(task());ctx.request_repaint();});}
}
impl eframe::App for App{
    fn update(&mut self,ctx:&egui::Context,_:&mut eframe::Frame){
        if let Some(rx)=&self.pending{match rx.try_recv(){Ok(r)=>{self.status=r.unwrap_or_else(|e|format!("Error: {e:#}"));self.pending=None;},Err(mpsc::TryRecvError::Disconnected)=>{self.pending=None;self.status="Operation failed.".into()},_=>{ctx.request_repaint_after(Duration::from_millis(200));}}}
        egui::CentralPanel::default().show(ctx,|ui|{
            ui.heading("Timezone Manager Lite");ui.label("Windows installation manager 0.1.0");ui.separator();
            if let Ok(p)=root(){let p=p.join("Extension");ui.label(format!("Installed: {}",installed(&p).unwrap_or_else(|_|"Not installed / damaged".into())));ui.label(p.display().to_string());}
            ui.add_space(12.0);
            ui.add_enabled_ui(self.pending.is_none(),|ui|{
                if ui.button("Install / update / repair").clicked(){self.confirm=true}
                if ui.button("Check GitHub version").clicked(){self.run(ctx,||{let (_,v,_)=latest(&client()?)?;Ok(format!("Latest stable extension: {v}"))})}
                if ui.button("Check local files").clicked(){self.run(ctx,||{check_files(&root()?.join("Extension"))?;Ok("Required files present (not a full hash audit).".into())})}
                if ui.button("Restore previous version").clicked(){self.roll=true}
                if ui.button("Open installation folder").clicked(){self.status=open_folder().unwrap_or_else(|e|e.to_string())}
                if ui.button("Open Chrome extensions").clicked(){self.status=open_chrome().unwrap_or_else(|e|e.to_string())}
            });
            ui.separator();ui.label(&self.status);ui.label("First install: export old settings, load fixed folder in Chrome, import settings, disable old copy. Reload after updates. No browser policy changes.");
        });
        if self.confirm{egui::Window::new("Confirm installation").collapsible(false).show(ctx,|ui|{ui.label("Download the latest stable v0.x ZIP, verify SHA-256 and replace the fixed folder?");if ui.button("Continue").clicked(){self.confirm=false;self.run(ctx,install)}if ui.button("Cancel").clicked(){self.confirm=false}});}
        if self.roll{egui::Window::new("Confirm rollback").collapsible(false).show(ctx,|ui|{ui.label("Restore the previous program files? Settings are not rolled back.");if ui.button("Restore").clicked(){self.roll=false;self.run(ctx,rollback)}if ui.button("Cancel").clicked(){self.roll=false}});}
    }
}
fn main()->eframe::Result<()>{
    eframe::run_native("Timezone Manager Lite",eframe::NativeOptions{viewport:egui::ViewportBuilder::default().with_inner_size([640.0,480.0]),..Default::default()},Box::new(|_|Ok(Box::new(App{status:"Ready".into(),pending:None,confirm:false,roll:false}))))
}
#[cfg(test)]mod tests{use super::*;#[test]fn versions(){assert!(version("0.0.10")>version("0.0.2"));assert_eq!(version("2.0"),None);assert_eq!(version("0.0.2"),Some((0,0,2)));}}
