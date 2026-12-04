const { COACHES } = require('../../data/coaches');

Page({
    data: {
        coaches: COACHES,
    },

    goDetail(event) {
        const id = event.currentTarget.dataset.id;
        wx.navigateTo({ url: `/pages/coach/coach?id=${id}` });
    },
});
