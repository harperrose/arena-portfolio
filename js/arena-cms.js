(function () {
  "use strict";

  var config = window.ARENA_CMS;
  if (!config) {
    window.arenaCMS = Promise.resolve();
    return;
  }

  function textOf(value) {
    if (!value) return "";
    if (typeof value === "string") return value;
    return value.plain || value.markdown || "";
  }

  function htmlOf(value) {
    if (!value) return "";
    if (typeof value === "string") return value;
    return value.html || value.plain || "";
  }

  function mediaOf(block) {
    var image = block.image || {};
    var src =
      (image.large && image.large.src) ||
      (image.medium && image.medium.src) ||
      image.src ||
      "";
    var attachment = block.attachment || {};
    var file = attachment.url || attachment.src || "";
    var type = (block.type || "").toLowerCase();
    var contentType = (attachment.content_type || image.content_type || "").toLowerCase();
    var isVideo = type === "attachment" && contentType.indexOf("video") === 0;
    return {
      src: isVideo ? file : src || file,
      video: isVideo,
      title: block.title || "",
      href: (block.source && block.source.url) || ""
    };
  }

  function isMedia(block) {
    var media = mediaOf(block);
    return Boolean(media.src);
  }

  function fetchJson(url) {
    return fetch(url).then(function (response) {
      if (!response.ok) throw new Error("Are.na " + response.status);
      return response.json();
    });
  }

  function fetchChannel(slug) {
    if (!slug) return Promise.resolve(null);
    return fetchJson(config.api + "/channels/" + encodeURIComponent(slug)).then(function (channel) {
      var blocks = [];
      function page(number) {
        return fetchJson(
          config.api +
            "/channels/" +
            encodeURIComponent(slug) +
            "/contents?per=100&page=" +
            number
        ).then(function (payload) {
          blocks = blocks.concat(payload.data || []);
          if (payload.meta && payload.meta.next_page) return page(payload.meta.next_page);
          return { channel: channel, blocks: blocks };
        });
      }
      return page(1);
    }).catch(function () {
      return null;
    });
  }

  function projectRecord(project, loaded) {
    var record = {
      id: project.id,
      title: project.title,
      url: project.page,
      description: project.description,
      capabilities: project.capabilities || [],
      channel: project.channel,
      blocks: []
    };
    if (!loaded || !(loaded.blocks || []).length) return record;
    if (loaded.channel && loaded.channel.title) record.title = loaded.channel.title;
    var description = textOf(loaded.channel && loaded.channel.description);
    if (description) record.description = description;
    record.blocks = loaded.blocks;
    return record;
  }

  function mediaElement(block, className) {
    var media = mediaOf(block);
    if (media.video) {
      var video = document.createElement("video");
      video.className = className || "";
      video.src = media.src;
      video.muted = true;
      video.loop = true;
      video.autoplay = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      return video;
    }
    var image = document.createElement("img");
    image.className = className || "img";
    image.src = media.src;
    image.alt = media.title;
    image.loading = "lazy";
    return image;
  }

  function fillHomepage(records) {
    var source = document.getElementById("project-source");
    if (!source) return;
    records.forEach(function (record) {
      var mediaBlocks = record.blocks.filter(isMedia);
      if (!mediaBlocks.length) return;
      var item = document.getElementById(record.id);
      if (!item) {
        item = document.createElement("div");
        item.id = record.id;
        item.className = "hd-project";
        source.appendChild(item);
      }
      item.innerHTML = "";
      item.appendChild(mediaElement(mediaBlocks[0], ""));
    });
    window.HD_PROJECTS = records.map(function (record) {
      return {
        id: record.id,
        title: record.title,
        url: record.url,
        description: record.description,
        capabilities: record.capabilities
      };
    });
  }

  function fillCaseStudy(record) {
    if (!record || !record.blocks.length) return;
    var title = document.querySelector(".title-wrap .title");
    if (title) title.textContent = record.title;

    var mediaBlocks = record.blocks.filter(isMedia);
    var textBlocks = record.blocks.filter(function (block) {
      return (block.type || "").toLowerCase() === "text" && textOf(block.content);
    });
    if (!mediaBlocks.length && !textBlocks.length) return;

    var wrap = document.querySelector(".image-wrap");
    if (!wrap) return;
    wrap.innerHTML = "";

    var hero = mediaBlocks[0];
    var nextImage = mediaBlocks.length > 1 ? mediaBlocks[mediaBlocks.length - 1] : null;
    var middle = mediaBlocks.slice(1, nextImage ? -1 : undefined);

    if (hero) {
      var heroNode = mediaElement(hero, "img case-study-hero");
      if (heroNode.tagName === "IMG") heroNode.loading = "eager";
      wrap.appendChild(heroNode);
    }

    if (record.description) {
      var intro = document.createElement("div");
      intro.className = "text-wrap mobile";
      var introText = document.createElement("p");
      introText.className = "navigation-item";
      introText.textContent = record.description;
      intro.appendChild(introText);
      wrap.appendChild(intro);
    }

    var pending = [];
    function flushPair() {
      if (!pending.length) return;
      if (pending.length === 1) {
        wrap.appendChild(pending[0]);
      } else {
        var row = document.createElement("div");
        row.className = "double";
        pending.forEach(function (node) {
          if (node.tagName === "IMG") node.classList.add("double");
          row.appendChild(node);
        });
        wrap.appendChild(row);
      }
      pending = [];
    }

    record.blocks.forEach(function (block) {
      if (block === hero || block === nextImage) return;
      if (isMedia(block)) {
        pending.push(mediaElement(block, "img"));
        if (pending.length === 2) flushPair();
        return;
      }
      if ((block.type || "").toLowerCase() === "text") {
        flushPair();
        var copy = document.createElement("div");
        copy.className = "text-wrap mobile";
        var paragraph = document.createElement("p");
        paragraph.className = "navigation-item";
        paragraph.innerHTML = htmlOf(block.content) || textOf(block.content);
        copy.appendChild(paragraph);
        wrap.appendChild(copy);
      }
    });
    flushPair();

    if (nextImage) {
      var nextThumb = document.querySelector(".next-project-image");
      if (nextThumb) nextThumb.src = mediaOf(nextImage).src;
    }
  }

  function fillInfo(sectionConfig, loaded) {
    if (!loaded || !loaded.blocks.length) return;
    var section = document.getElementById(sectionConfig.section);
    if (!section) return;
    var grid = section.querySelector("._3cols");
    if (!grid) return;
    var cards = loaded.blocks.filter(isMedia);
    if (!cards.length) return;
    grid.innerHTML = "";
    cards.forEach(function (block) {
      var media = mediaOf(block);
      var link = document.createElement("a");
      link.className = "img w-inline-block";
      link.href = media.href || media.src;
      var caption = document.createElement("h2");
      caption.className = "image-caption-text info";
      caption.textContent = media.title || textOf(block.description) || "";
      link.appendChild(caption);
      link.appendChild(mediaElement(block, "info-page-item_image"));
      grid.appendChild(link);
    });
    var heading = section.querySelector(".heading");
    if (heading && loaded.channel && loaded.channel.title) heading.textContent = loaded.channel.title;
  }

  var projectLoads = config.projects.map(function (project) {
    return fetchChannel(project.channel).then(function (loaded) {
      return projectRecord(project, loaded);
    });
  });

  var infoLoads = (config.info || []).map(function (section) {
    return fetchChannel(section.channel).then(function (loaded) {
      return { section: section, loaded: loaded };
    });
  });

  window.arenaCMS = Promise.all([Promise.all(projectLoads), Promise.all(infoLoads)]).then(function (result) {
    var records = result[0];
    var page = document.body.getAttribute("data-arena-page") || "";
    if (document.getElementById("project-source")) fillHomepage(records);
    var current = records.find(function (record) {
      return record.page === page || record.id === page;
    });
    if (current) fillCaseStudy(current);
    result[1].forEach(function (entry) {
      fillInfo(entry.section, entry.loaded);
    });
  });
})();
