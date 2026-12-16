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
fn root() -> Result<PathBuf> { Ok(PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or_else(||anyhow!("未找到 Windows 用户本地应用数据目录"))?).join("TimezoneManagerLite")) }
fn installed(p:&Path) -> Result<String> {
    let v:serde_json::Value=serde_json::from_slice(&fs::read(p.join("manifest.json"))?)?;
    if v["name"] != "Timezone Manager Lite" { bail!("安装目录中的扩展名称不正确"); }
    let s=v["version"].as_str().context("扩展清单缺少版本号")?;
    version(s).context("扩展版本号格式无效")?;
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
    let (_,r,s,a)=candidates.into_iter().max_by_key(|x|x.0).context("GitHub 尚未找到可用的稳定版扩展安装包")?;
    Ok((r,s,a))
}
fn check_files(p:&Path)->Result<()> {
    installed(p)?;
    for f in ["main.js","bridge.js","shared/china-domains.js","shared/timezone-core.js","popup/popup.html","options/options.html"] {
        if !p.join(f).is_file(){bail!("缺少必要文件：{f}")}
    }
    Ok(())
}
fn install_one(c:&Client,v:&str,a:&Asset,firefox:bool)->Result<String>{
    let base=root()?;fs::create_dir_all(&base)?;
    let dest=base.join(if firefox {"Firefox"} else {"Extension"});
    let prev=base.join(if firefox {"FirefoxPrevious"} else {"Previous"});
    if let Ok(old)=installed(&dest){if version(&old)>version(&v){bail!("检测到目标版本低于当前版本，已阻止降级操作")}}
    let expected=a.digest.as_deref().and_then(|s|s.strip_prefix("sha256:")).context("GitHub Release 未提供 SHA-256 校验值")?;
    let url=format!("https://github.com/Aurora209/TimezoneManagerLite/releases/download/v{v}/{}",a.name);
    if a.browser_download_url!=url{bail!("下载地址与 GitHub Release 记录不一致")}
    let response=c.get(url).send()?.error_for_status()?;
    let mut bytes=Vec::new();response.take(LIMIT+1).read_to_end(&mut bytes)?;
    if bytes.len() as u64>LIMIT {bail!("安装包超过允许的大小限制")}
    if format!("{:x}",Sha256::digest(&bytes))!=expected.to_ascii_lowercase(){bail!("SHA-256 校验失败，安装包可能已损坏或被篡改")}
    let temp=tempfile::tempdir_in(&base)?;let stage=temp.path().join("stage");fs::create_dir(&stage)?;
    let package_bytes=bytes;
    let mut archive=zip::ZipArchive::new(io::Cursor::new(&package_bytes))?;
    let mut total=0u64;
    for i in 0..archive.len(){
        let mut f=archive.by_index(i)?;
        let path=f.enclosed_name().context("安装包包含不安全的文件路径")?;
        if f.unix_mode().is_some_and(|m|m & 0o170000 == 0o120000){bail!("安装包包含不允许的符号链接")}
        total=total.checked_add(f.size()).context("安装包解压大小异常")?;
        if total>LIMIT{bail!("解压后的文件总大小超过安全限制")}
        let out=stage.join(path);
        if f.is_dir(){fs::create_dir_all(&out)?;}else{
            if let Some(p)=out.parent(){fs::create_dir_all(p)?;}
            let mut w=fs::OpenOptions::new().write(true).create_new(true).open(out)?;
            io::copy(&mut f,&mut w)?;
        }
    }
    check_files(&stage)?;if installed(&stage)?!=v{bail!("安装包内部版本号与 GitHub Release 不一致")}
    let manifest:serde_json::Value=serde_json::from_slice(&fs::read(stage.join("manifest.json"))?)?;
    if firefox != manifest.get("browser_specific_settings").is_some(){bail!("安装包浏览器类型不匹配")}
    if firefox { fs::write(stage.join("TimezoneManagerLite.xpi"), &package_bytes)?; }
    let old=temp.path().join("old");
    if dest.exists(){fs::rename(&dest,&old)?;}
    if let Err(e)=fs::rename(&stage,&dest){
        if old.exists(){if let Err(re)=fs::rename(&old,&dest){let saved=temp.keep();bail!("安装失败且旧版本恢复失败：{re}。旧文件保留在 {}",saved.display())}}
        return Err(e.into())
    }
    if old.exists(){
        if prev.exists(){if let Err(e)=fs::remove_dir_all(&prev){let saved=temp.keep();bail!("新版本已安装，但清理旧备份失败：{e}。旧文件保留在 {}",saved.display())}}
        if let Err(e)=fs::rename(&old,&prev){let saved=temp.keep();bail!("新版本已安装，但移动旧备份失败：{e}。旧文件保留在 {}",saved.display())}
    }
    Ok(format!("{} 扩展 v{v} 文件已就绪。",if firefox {"Firefox"} else {"Chrome"}))
}
fn install()->Result<String>{
    let c=client()?;let (release,v,chrome)=latest(&c)?;
    let name=format!("TimezoneManagerLite_{v}_Firefox_unsigned.xpi");
    let signed=format!("TimezoneManagerLite_{v}_Firefox_signed.xpi");
    let firefox=release.assets.iter().find(|a|a.name==signed).or_else(||release.assets.iter().find(|a|a.name==name)).context("当前 Release 缺少 Firefox 安装包，未修改本地文件")?;
    let base=root()?;
    for dir in ["Extension","Firefox"] {
        if let Ok(old)=installed(&base.join(dir)){if version(&old)>version(&v){bail!("检测到较新本地版本，已阻止降级")}}
    }
    let a=install_one(&c,&v,&chrome,false);
    let b=install_one(&c,&v,firefox,true);
    match (a,b){
        (Ok(a),Ok(b))=>Ok(format!("{a} {b} 请分别在浏览器中加载或重新加载。Firefox 签名版可正式安装；未签名版仍需临时加载。")),
        (a,b)=>bail!("Chrome：{}；Firefox：{}",a.unwrap_or_else(|e|format!("失败：{e:#}")),b.unwrap_or_else(|e|format!("失败：{e:#}")))
    }
}
fn rollback_one(firefox:bool)->Result<String>{
    let base=root()?;let dest=base.join(if firefox {"Firefox"} else {"Extension"});let prev=base.join(if firefox {"FirefoxPrevious"} else {"Previous"});
    if !prev.exists() { bail!("没有可用的上一版本备份。"); }
    check_files(&prev)?;
    let temp=tempfile::tempdir_in(&base)?;let old=temp.path().join("old");
    if dest.exists(){fs::rename(&dest,&old)?;}
    if let Err(e)=fs::rename(&prev,&dest){
        if old.exists(){if let Err(re)=fs::rename(&old,&dest){let saved=temp.keep();bail!("安装失败且旧版本恢复失败：{re}。旧文件保留在 {}",saved.display())}}return Err(e.into())
    }
    if old.exists(){if let Err(e)=fs::rename(&old,&prev){let saved=temp.keep();bail!("已恢复上一版本，但当前版本备份保留在 {}：{e}",saved.display())}}
    Ok(format!("{} 已恢复上一版本，请重新加载。",if firefox {"Firefox"} else {"Chrome"}))
}
fn rollback()->Result<String>{
    let a=rollback_one(false);let b=rollback_one(true);
    match (a,b){
        (Ok(a),Ok(b))=>Ok(format!("{a} {b}")),
        (a,b)=>bail!("Chrome：{}；Firefox：{}",a.unwrap_or_else(|e|format!("未恢复：{e:#}")),b.unwrap_or_else(|e|format!("未恢复：{e:#}")))
    }
}
fn open_folder()->Result<String>{let p=root()?;fs::create_dir_all(&p)?;Command::new("explorer.exe").arg(p).spawn()?;Ok("已打开扩展安装目录。".into())}
fn open_chrome()->Result<String>{
    let candidates=[std::env::var_os("PROGRAMFILES"),std::env::var_os("PROGRAMFILES(X86)"),std::env::var_os("LOCALAPPDATA")];
    for p in candidates.into_iter().flatten(){let exe=PathBuf::from(p).join("Google/Chrome/Application/chrome.exe");if exe.is_file(){Command::new(exe).arg("chrome://extensions/").spawn()?;return Ok("已打开 Chrome 扩展管理页面。".into())}}
    bail!("未能自动找到 Chrome。请在浏览器地址栏手动打开 chrome://extensions/。")
}
fn open_firefox()->Result<String>{
    for p in [std::env::var_os("PROGRAMFILES"),std::env::var_os("PROGRAMFILES(X86)"),std::env::var_os("LOCALAPPDATA")].into_iter().flatten(){
        let exe=PathBuf::from(p).join("Mozilla Firefox/firefox.exe");
        if exe.is_file(){Command::new(exe).arg("about:addons").spawn()?;return Ok("已打开 Firefox 扩展管理。签名版选择从文件安装；未签名版使用 about:debugging 临时加载。".into())}
    }
    bail!("未找到 Firefox，请手动打开 about:debugging#/runtime/this-firefox")
}
struct App{status:String, pending:Option<mpsc::Receiver<Result<String>>>,confirm:bool,roll:bool}
impl App{
    fn run(&mut self,ctx:&egui::Context, task:fn()->Result<String>){let(tx,rx)=mpsc::channel();self.pending=Some(rx);self.status="正在处理，请稍候……".into();let ctx=ctx.clone();std::thread::spawn(move||{let _=tx.send(task());ctx.request_repaint();});}
}
impl eframe::App for App{
    fn update(&mut self,ctx:&egui::Context,_:&mut eframe::Frame){
        if let Some(rx)=&self.pending{
            match rx.try_recv(){
                Ok(r)=>{self.status=r.unwrap_or_else(|e|format!("操作失败：{e:#}"));self.pending=None;},
                Err(mpsc::TryRecvError::Disconnected)=>{self.pending=None;self.status="操作失败，请查看状态信息后重试。".into()},
                _=>{ctx.request_repaint_after(Duration::from_millis(200));}
            }
        }
        egui::CentralPanel::default().show(ctx,|ui|{
            ui.horizontal(|ui|{
                ui.heading("时区管理器 Lite");
                ui.add_space(8.0);
                ui.label(egui::RichText::new("Windows 安装与更新工具 · 0.1.0").color(egui::Color32::from_rgb(90,110,125)));
            });
            ui.label("统一安装、更新和修复 Chrome / Firefox 时区扩展文件");
            ui.separator();
            ui.group(|ui|{
                ui.heading("安装状态");
                if let Ok(p)=root(){
                    for (name,dir) in [("Chrome","Extension"),("Firefox","Firefox")] {
                        let path=p.join(dir);
                        let v=check_files(&path).and_then(|_|installed(&path)).unwrap_or_else(|_|"尚未安装 / 文件不完整".into());
                        ui.label(format!("{name} 文件版本：{v}"));
                        ui.label(egui::RichText::new(path.display().to_string()).small());
                    }
                } else {
                    ui.label("无法读取 Windows 本地应用数据目录。");
                }
            });
            ui.add_space(10.0);
            ui.heading("常用操作");
            ui.add_enabled_ui(self.pending.is_none(),|ui|{
                egui::Grid::new("manager_actions").num_columns(2).spacing([12.0,10.0]).show(ui,|ui|{
                    if ui.add_sized([310.0,42.0],egui::Button::new("安装 / 更新 / 修复扩展")).clicked(){self.confirm=true}
                    if ui.add_sized([310.0,42.0],egui::Button::new("检查 GitHub 最新版本")).clicked(){self.run(ctx,||{let (_,v,_)=latest(&client()?)?;Ok(format!("GitHub 最新稳定版：v{v}"))})}
                    ui.end_row();
                    if ui.add_sized([310.0,42.0],egui::Button::new("检查本地扩展文件")).clicked(){self.run(ctx,||{let p=root()?;check_files(&p.join("Extension"))?;check_files(&p.join("Firefox"))?;if !p.join("Firefox/TimezoneManagerLite.xpi").is_file(){bail!("缺少 Firefox XPI")}Ok("两个浏览器必要文件检查通过（非完整哈希审计）。".into())})}
                    if ui.add_sized([310.0,42.0],egui::Button::new("恢复上一版本")).clicked(){self.roll=true}
                    ui.end_row();
                    if ui.add_sized([310.0,42.0],egui::Button::new("打开安装目录")).clicked(){self.status=open_folder().unwrap_or_else(|e|format!("操作失败：{e}"))}
                    if ui.add_sized([310.0,42.0],egui::Button::new("打开 Chrome 扩展管理")).clicked(){self.status=open_chrome().unwrap_or_else(|e|format!("操作失败：{e}"))}
                    ui.end_row();
                    if ui.add_sized([310.0,42.0],egui::Button::new("打开 Firefox 扩展加载")).clicked(){self.status=open_firefox().unwrap_or_else(|e|format!("操作失败：{e}"))}
                    if ui.add_sized([310.0,42.0],egui::Button::new("打开 Firefox 固定目录")).clicked(){self.status=match root().and_then(|p|{let d=p.join("Firefox");fs::create_dir_all(&d)?;Command::new("explorer.exe").arg(d).spawn()?;Ok("请选择 TimezoneManagerLite.xpi。".into())}){Ok(m)=>m,Err(e)=>format!("操作失败：{e}")};}
                    ui.end_row();
                });
            });
            ui.add_space(8.0);
            ui.group(|ui|{
                ui.label(egui::RichText::new("运行状态").strong());
                ui.label(&self.status);
            });
            ui.add_space(6.0);
            ui.group(|ui|{
                ui.label(egui::RichText::new("首次迁移说明").strong());
                ui.label("① 在旧扩展设置页导出设置备份。 ② 安装后打开 Chrome 扩展管理，加载固定目录。");
                ui.label("③ 在新扩展设置页导入备份，确认正常后停用旧扩展。");
                ui.label("Chrome 更新后点击重新加载；Firefox 签名版从文件安装，未签名版仅供临时加载。");
            });
            ui.add_space(4.0);
            ui.label(egui::RichText::new("安全说明：本工具只管理扩展文件，不修改 Chrome 安全策略；扩展本身仍保持离线运行。").small().color(egui::Color32::from_rgb(100,110,120)));
        });
        if self.confirm{
            egui::Window::new("确认安装或更新").collapsible(false).resizable(false).show(ctx,|ui|{
                ui.label("将同时下载 Chrome ZIP 和 Firefox XPI，分别验证 SHA-256 并安装到固定目录。");
                ui.label("两个浏览器独立备份；如其中一个失败，将显示各自结果。");
                ui.horizontal(|ui|{
                    if ui.button("开始安装").clicked(){self.confirm=false;self.run(ctx,install)}
                    if ui.button("取消").clicked(){self.confirm=false}
                });
            });
        }
        if self.roll{
            egui::Window::new("确认恢复上一版本").collapsible(false).resizable(false).show(ctx,|ui|{
                ui.label("确定恢复上一版本的扩展文件吗？");
                ui.label("注意：此操作不会回滚扩展设置。");
                ui.horizontal(|ui|{
                    if ui.button("确认恢复").clicked(){self.roll=false;self.run(ctx,rollback)}
                    if ui.button("取消").clicked(){self.roll=false}
                });
            });
        }
    }
}
fn install_chinese_font(ctx: &egui::Context) {
    // Prefer common Simplified Chinese system fonts; fall back to bundled egui fonts.
    let candidates = [
        r"C:\Windows\Fonts\simhei.ttf",
        r"C:\Windows\Fonts\msyh.ttf",
        r"C:\Windows\Fonts\Deng.ttf",
    ];
    for path in candidates {
        if let Ok(bytes) = fs::read(path) {
            let mut fonts = egui::FontDefinitions::default();
            fonts.font_data.insert(
                "timezone-manager-cjk".to_owned(),
                egui::FontData::from_owned(bytes).into(),
            );
            for family in [egui::FontFamily::Proportional, egui::FontFamily::Monospace] {
                fonts.families.entry(family).or_default().insert(0, "timezone-manager-cjk".to_owned());
            }
            ctx.set_fonts(fonts);
            return;
        }
    }
}
fn main()->eframe::Result<()>{
    eframe::run_native("时区管理器 Lite",eframe::NativeOptions{viewport:egui::ViewportBuilder::default().with_inner_size([760.0,590.0]),..Default::default()},Box::new(|cc|{install_chinese_font(&cc.egui_ctx);Ok(Box::new(App{status:"就绪。首次使用请先备份旧扩展设置。".into(),pending:None,confirm:false,roll:false}))}))
}
#[cfg(test)]mod tests{use super::*;#[test]fn versions(){assert!(version("0.0.10")>version("0.0.2"));assert_eq!(version("2.0"),None);assert_eq!(version("0.0.2"),Some((0,0,2)));}}
