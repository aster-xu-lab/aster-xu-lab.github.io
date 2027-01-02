/* global AsterXuTheme, CONFIG */

HTMLElement.prototype.wrap = function(wrapper) {
  this.parentNode.insertBefore(wrapper, this);
  this.parentNode.removeChild(this);
  wrapper.appendChild(this);
};

AsterXuTheme.plugins = {

  typing: function(text) {
    if (!('Typed' in window)) { return; }

    var typed = new window.Typed('#subtitle', {
      strings: [
        '  ',
        text
      ],
      cursorChar: CONFIG.typing.cursorChar,
      typeSpeed : CONFIG.typing.typeSpeed,
      loop      : CONFIG.typing.loop
    });
    typed.stop();
    var subtitle = document.getElementById('subtitle');
    if (subtitle) {
      subtitle.innerText = '';
    }
    jQuery(document).ready(function() {
      typed.start();
    });
  },

  fancyBox: function(selector) {
    if (!CONFIG.image_zoom.enable || !('fancybox' in jQuery)) { return; }

    jQuery(selector || '.markdown-body :not(a) > img, .markdown-body > img').each(function() {
      var $image = jQuery(this);
      var imageUrl = $image.attr('data-src') || $image.attr('src') || '';
      if (CONFIG.image_zoom.img_url_replace) {
        var rep = CONFIG.image_zoom.img_url_replace;
        var r1 = rep[0] || '';
        var r2 = rep[1] || '';
        if (r1) {
          if (/^re:/.test(r1)) {
            r1 = r1.replace(/^re:/, '');
            var reg = new RegExp(r1, 'gi');
            imageUrl = imageUrl.replace(reg, r2);
          } else {
            imageUrl = imageUrl.replace(r1, r2);
          }
        }
      }
      var $imageWrap = $image.wrap(`
        <a class="fancybox fancybox.image" href="${imageUrl}"
          itemscope itemtype="http://schema.org/ImageObject" itemprop="url"></a>`
      ).parent('a');
      if ($imageWrap.length !== 0) {
        if ($image.is('.group-image-container img')) {
          $imageWrap.attr('data-fancybox', 'group').attr('rel', 'group');
        } else {
          $imageWrap.attr('data-fancybox', 'default').attr('rel', 'default');
        }

        var imageTitle = $image.attr('title') || $image.attr('alt');
        if (imageTitle) {
          $imageWrap.attr('title', imageTitle).attr('data-caption', imageTitle);
        }
      }
    });

    jQuery.fancybox.defaults.hash = false;
    jQuery('.fancybox').fancybox({
      loop   : true,
      helpers: {
        overlay: {
          locked: false
        }
      }
    });
  },

  imageCaption: function(selector) {
    if (!CONFIG.image_caption.enable) { return; }

    jQuery(selector || `.markdown-body > p > img, .markdown-body > figure > img,
      .markdown-body > p > a.fancybox, .markdown-body > figure > a.fancybox`).each(function() {
      var $target = jQuery(this);
      var $figcaption = $target.next('figcaption');
      if ($figcaption.length !== 0) {
        $figcaption.addClass('image-caption');
      } else {
        var imageTitle = $target.attr('title') || $target.attr('alt');
        if (imageTitle) {
          $target.after(`<figcaption aria-hidden="true" class="image-caption">${imageTitle}</figcaption>`);
        }
      }
    });
  },

  codeWidget() {
    var enableLang = CONFIG.code_language.enable && CONFIG.code_language.default;
    var enableCopy = CONFIG.copy_btn && 'ClipboardJS' in window;
    if (!enableLang && !enableCopy) {
      return;
    }

    function getBgClass(ele) {
      return AsterXuTheme.utils.getBackgroundLightness(ele) >= 0 ? 'code-widget-light' : 'code-widget-dark';
    }

    jQuery('.markdown-body pre').each(function() {
      var $pre = jQuery(this);
      if ($pre.find('code.mermaid').length > 0) {
        return;
      }
      if ($pre.find('span.line').length > 0) {
        return;
      }

      var lang = '';

      if (enableLang) {
        lang = CONFIG.code_language.default;
        if ($pre[0].children.length > 0 && $pre[0].children[0].classList.length >= 2 && $pre.children().hasClass('hljs')) {
          lang = $pre[0].children[0].classList[1];
        } else if ($pre[0].getAttribute('data-language')) {
          lang = $pre[0].getAttribute('data-language');
        } else if ($pre.parent().hasClass('sourceCode') && $pre[0].children.length > 0 && $pre[0].children[0].classList.length >= 2) {
          lang = $pre[0].children[0].classList[1];
          $pre.parent().addClass('code-wrapper');
        } else if ($pre.parent().hasClass('markdown-body') && $pre[0].classList.length === 0) {
          $pre.wrap('<div class="code-wrapper"></div>');
        }
        lang = lang.toUpperCase().replace('NONE', CONFIG.code_language.default);
      }

      var bgClass = getBgClass($pre[0]);
      if (enableCopy) {
        var langText = (lang && lang !== 'PLAINTEXT' && lang !== 'TEXT') ? lang : '';
        var $button = jQuery('<button type="button" class="code-widget ' + bgClass + ' copy-btn" data-clipboard-snippet></button>');
        if (langText) {
          $button.append(jQuery('<span class="copy-btn__lang"></span>').text(langText));
        }
        $button.append('<svg class="ax-inline-ico" aria-hidden="true" focusable="false"><use href="#ax-icon-copy"></use></svg>');
        $button.append(jQuery('<span class="copy-btn__label"></span>').text('复制'));
        $button.attr('aria-label', langText ? '复制代码 ' + langText : '复制代码');
        $pre.append($button);
      } else {
        $pre.append('<div class="code-widget ' + bgClass + '">' + lang + '</div>');
      }
    });

    // Initialize ClipboardJS once for all copy buttons
    if (enableCopy && !AsterXuTheme.plugins._clipboard) {
      AsterXuTheme.plugins._clipboard = new ClipboardJS('.copy-btn', {
        target: function(trigger) {
          var nodes = trigger.parentNode.childNodes;
          for (var i = 0; i < nodes.length; i++) {
            if (nodes[i].tagName === 'CODE') {
              return nodes[i];
            }
          }
        }
      });
      var copyStatus = document.getElementById('code-copy-status');
      var statusTimer;
      var iconTimers = new WeakMap();
      AsterXuTheme.plugins._clipboard.on('success', function(e) {
        e.clearSelection();
        var btn = e.trigger;
        var icon = btn.querySelector('use');
        var label = btn.querySelector('.copy-btn__label');
        if (icon) icon.setAttribute('href', '#ax-icon-success');
        if (label) label.textContent = '已复制';
        btn.classList.add('is-copied');
        clearTimeout(iconTimers.get(btn));
        iconTimers.set(btn, setTimeout(function() {
          if (icon) icon.setAttribute('href', '#ax-icon-copy');
          if (label) label.textContent = '复制';
          btn.classList.remove('is-copied');
        }, 2000));
        if (copyStatus) {
          copyStatus.textContent = '代码已复制';
          clearTimeout(statusTimer);
          statusTimer = setTimeout(function() { copyStatus.textContent = ''; }, 2000);
        }
      });
    }
  }
};
