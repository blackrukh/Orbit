//! Optional on-demand cover lookup via the community-maintained Libretro
//! thumbnail service. Nothing is bundled or fetched for games the user does
//! not own. Failed lookups leave the normal placeholder intact.
use std::{fs, path::{Path,PathBuf}, time::Duration};
use url::Url;

fn thumbnail_directory(console: &str) -> Option<&'static str> {
    match console {
        "Wii" => Some("Nintendo - Wii"),
        "Wii U" => Some("Nintendo - Wii U"),
        "Switch" => Some("Nintendo - Nintendo Switch"),
        "PS2" => Some("Sony - PlayStation 2"),
        "PS3" => Some("Sony - PlayStation 3"),
        "PS4" => Some("Sony - PlayStation 4"),
        "Xbox 360" => Some("Microsoft - Xbox 360"),
        _ => None,
    }
}

fn candidates(title: &str) -> Vec<String> {
    // No-Intro names often put the leading article at the end. Scanned ISO
    // filenames may also be all caps and omit the region. Try both forms.
    let original=title.trim().replace('_', " ");
    let words=original.split_whitespace().enumerate().map(|(i,word)| {
        let lower=word.to_lowercase();
        if i>0 && ["of","and","in","to","a","for","on","by","with"].contains(&lower.as_str()) {
            return lower;
        }
        let mut chars=lower.chars();
        chars.next().map(|first|format!("{}{}",first.to_uppercase(),chars.as_str()))
            .unwrap_or_default()
    }).collect::<Vec<_>>().join(" ");
    let reordered=if let Some((name,rest))=words.split_once(", The - ") {
        format!("The {name} - {rest}")
    } else {words.clone()};
    let mut result=Vec::new();
    for title in [original.as_str(),words.as_str(),reordered.as_str()] {
        let clean=title.split(" (").next().unwrap_or(title).trim();
        for name in [title.to_string(),clean.to_string(),format!("{clean} (USA)"),
            format!("{clean} (Europe)"),format!("{clean} (Europe, Australia) (En,Fr,De,Es,It)")] {
            if !name.is_empty() && !result.contains(&name) {result.push(name);}
        }
    }
    result
}

fn url_for(system:&str,name:&str)->Result<Url,String>{
    let mut url=Url::parse("https://thumbnails.libretro.com/").map_err(|e|e.to_string())?;
    url.path_segments_mut().map_err(|_|"Invalid thumbnail URL")?
        .push(system).push("Named_Boxarts").push(&format!("{name}.png"));
    Ok(url)
}

pub fn fetch_cover(console:&str,title:&str,cache:&Path)->Result<Option<PathBuf>,String>{
    let Some(system)=thumbnail_directory(console) else{return Ok(None)};
    let client=reqwest::blocking::Client::builder().timeout(Duration::from_secs(4))
        .user_agent("Orbit/0.4 (personal library cover lookup)")
        .build().map_err(|e|e.to_string())?;
    for candidate in candidates(title) {
        let url=url_for(system,&candidate)?;
        // Keep searching for a different filename on 404, but don't retry
        // every candidate when offline or rate-limited.
        let response=match client.get(url).send(){
            Ok(resp) if resp.status()==reqwest::StatusCode::NOT_FOUND =>continue,
            Ok(resp) if resp.status().is_success()=>resp,
            Ok(_)=>return Ok(None),
            Err(_)=>return Ok(None),
        };
        if response.content_length().is_some_and(|n|n>8*1024*1024){continue}
        let Ok(bytes)=response.bytes() else{continue};
        if bytes.len()>8*1024*1024 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {continue}
        if let Some(parent)=cache.parent(){fs::create_dir_all(parent).map_err(|e|e.to_string())?}
        fs::write(cache,&bytes).map_err(|e|e.to_string())?;
        return Ok(Some(cache.to_path_buf()));
    }
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn zelda_reorders_title(){
        let options=candidates("LEGEND OF ZELDA, THE - TWILIGHT PRINCESS");
        assert!(options.contains(&"Legend of Zelda, The - Twilight Princess (USA)".to_string()));
        assert!(options.contains(&"The Legend of Zelda - Twilight Princess".to_string()));
    }
    #[test] fn paths_escape_slashes(){let url=url_for("Nintendo - Wii", "A/B").unwrap();assert!(url.as_str().contains("A%2FB.png"));}
    #[test] fn known_systems(){assert!(thumbnail_directory("Wii").is_some());assert!(thumbnail_directory("Mystery").is_none());}
}
